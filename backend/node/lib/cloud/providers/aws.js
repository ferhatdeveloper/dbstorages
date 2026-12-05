/**
 * AWS EC2 driver (BYOK).
 * Only this module may call AWS EC2 / Pricing APIs for cloud compute.
 */
const {
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
  StartInstancesCommand,
  StopInstancesCommand,
  RebootInstancesCommand,
  DescribeInstancesCommand,
  DescribeImagesCommand,
  CreateTagsCommand,
  CreateSecurityGroupCommand,
  AuthorizeSecurityGroupIngressCommand,
  DescribeSecurityGroupsCommand,
  DescribeVpcsCommand,
  ImportKeyPairCommand,
  DeleteKeyPairCommand,
} = require('@aws-sdk/client-ec2');
const { PricingClient, GetProductsCommand } = require('@aws-sdk/client-pricing');
const { CloudProvider } = require('../providerInterface');
const { withRetry, cloudError } = require('../errors');
const {
  getAwsSeedServerTypes,
  getAwsSeedLocations,
  findAwsSeedServerType,
  pricingLocationForRegion,
  AWS_CURRENCY,
} = require('../catalog/awsSeed');
const { hourlyToMonthly, applyRetailMarkup } = require('../catalog/markup');

/**
 * Parse encrypted/plain credential blob.
 * Accepts JSON `{ accessKeyId, secretAccessKey }` or `AKIA...:secret`.
 * @param {string|null|undefined} raw
 * @returns {{ accessKeyId: string, secretAccessKey: string }|null}
 */
function parseAwsCredentials(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith('{')) {
    try {
      const j = JSON.parse(s);
      const accessKeyId = String(j.accessKeyId || j.AccessKeyId || '').trim();
      const secretAccessKey = String(
        j.secretAccessKey || j.SecretAccessKey || ''
      ).trim();
      if (accessKeyId && secretAccessKey) return { accessKeyId, secretAccessKey };
    } catch {
      return null;
    }
    return null;
  }
  const idx = s.indexOf(':');
  if (idx > 0) {
    const accessKeyId = s.slice(0, idx).trim();
    const secretAccessKey = s.slice(idx + 1).trim();
    if (accessKeyId && secretAccessKey) return { accessKeyId, secretAccessKey };
  }
  return null;
}

function encodeAwsCredentials(accessKeyId, secretAccessKey) {
  return JSON.stringify({
    accessKeyId: String(accessKeyId || '').trim(),
    secretAccessKey: String(secretAccessKey || '').trim(),
  });
}

function mapInstanceState(state) {
  const n = String(state || '').toLowerCase();
  if (n === 'running') return 'running';
  if (n === 'pending') return 'initializing';
  if (n === 'stopping' || n === 'shutting-down') return 'off';
  if (n === 'stopped' || n === 'terminated') return 'off';
  return n || 'unknown';
}

class AwsProvider extends CloudProvider {
  /**
   * @param {{
   *   accessKeyId?: string,
   *   secretAccessKey?: string,
   *   apiToken?: string,
   *   region?: string,
   *   defaultRegion?: string,
   *   ec2Client?: object,
   *   pricingClient?: object,
   * }} opts
   */
  constructor(opts = {}) {
    super();
    let accessKeyId = opts.accessKeyId || '';
    let secretAccessKey = opts.secretAccessKey || '';
    if ((!accessKeyId || !secretAccessKey) && opts.apiToken) {
      const parsed = parseAwsCredentials(opts.apiToken);
      if (parsed) {
        accessKeyId = parsed.accessKeyId;
        secretAccessKey = parsed.secretAccessKey;
      }
    }
    if (!accessKeyId) accessKeyId = process.env.AWS_ACCESS_KEY_ID || '';
    if (!secretAccessKey) {
      secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || '';
    }
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.region =
      opts.region ||
      opts.defaultRegion ||
      process.env.AWS_DEFAULT_REGION ||
      'eu-central-1';
    this._ec2 = opts.ec2Client || null;
    this._pricing = opts.pricingClient || null;
    this._sgCache = null;
  }

  _configured() {
    return Boolean(this.accessKeyId && this.secretAccessKey);
  }

  _ensureConfigured() {
    if (!this._configured() && !this._ec2) {
      throw cloudError(
        503,
        'Cloud provider API token not configured',
        'provider_unconfigured'
      );
    }
  }

  _credentials() {
    return {
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
    };
  }

  _ec2Client(region = this.region) {
    if (this._ec2) return this._ec2;
    this._ensureConfigured();
    return new EC2Client({
      region,
      credentials: this._credentials(),
    });
  }

  _pricingClient() {
    if (this._pricing) return this._pricing;
    this._ensureConfigured();
    // Pricing API is only hosted in us-east-1
    return new PricingClient({
      region: 'us-east-1',
      credentials: this._credentials(),
    });
  }

  async _send(client, command) {
    return withRetry(async () => {
      try {
        return await client.send(command);
      } catch (err) {
        const status = err.$metadata?.httpStatusCode || 502;
        const msg = err.message || 'Provider API error';
        const wrapped = cloudError(status, msg, 'provider_api');
        wrapped.response = { status };
        throw wrapped;
      }
    });
  }

  _mapInstance(inst, region = this.region) {
    if (!inst) return null;
    const tags = {};
    for (const t of inst.Tags || []) {
      if (t.Key) tags[t.Key] = t.Value || '';
    }
    const name =
      tags.Name ||
      tags.name ||
      (inst.InstanceId ? String(inst.InstanceId) : 'ec2');
    return {
      externalId: String(inst.InstanceId),
      name,
      status: mapInstanceState(inst.State?.Name),
      serverType: inst.InstanceType || null,
      image: inst.ImageId || null,
      location: region,
      ipv4: inst.PublicIpAddress || inst.PrivateIpAddress || null,
      ipv6: null,
      labels: tags,
      raw: inst,
    };
  }

  async _describeInstance(externalId, region = this.region) {
    const client = this._ec2Client(region);
    const data = await this._send(
      client,
      new DescribeInstancesCommand({ InstanceIds: [String(externalId)] })
    );
    const inst = data.Reservations?.[0]?.Instances?.[0];
    return this._mapInstance(inst, region);
  }

  async _ensureSshSecurityGroup(client) {
    if (this._sgCache) return this._sgCache;
    const name = 'dbstorages-ssh';
    try {
      const existing = await this._send(
        client,
        new DescribeSecurityGroupsCommand({
          Filters: [{ Name: 'group-name', Values: [name] }],
        })
      );
      const g = existing.SecurityGroups?.[0];
      if (g?.GroupId) {
        this._sgCache = g.GroupId;
        return this._sgCache;
      }
    } catch {
      /* create below */
    }

    let vpcId;
    try {
      const vpcs = await this._send(
        client,
        new DescribeVpcsCommand({
          Filters: [{ Name: 'isDefault', Values: ['true'] }],
        })
      );
      vpcId = vpcs.Vpcs?.[0]?.VpcId;
    } catch {
      vpcId = undefined;
    }

    const created = await this._send(
      client,
      new CreateSecurityGroupCommand({
        GroupName: name,
        Description: 'dbstorages SSH access',
        ...(vpcId ? { VpcId: vpcId } : {}),
      })
    );
    const groupId = created.GroupId;
    try {
      await this._send(
        client,
        new AuthorizeSecurityGroupIngressCommand({
          GroupId: groupId,
          IpPermissions: [
            {
              IpProtocol: 'tcp',
              FromPort: 22,
              ToPort: 22,
              IpRanges: [{ CidrIp: '0.0.0.0/0', Description: 'SSH' }],
            },
          ],
        })
      );
    } catch (err) {
      // Duplicate rule is fine
      if (!/InvalidPermission\.Duplicate/i.test(err.message || '')) {
        throw err;
      }
    }
    this._sgCache = groupId;
    return groupId;
  }

  _cloudInitFromSshKeys(sshKeys) {
    const keys = (sshKeys || []).filter(Boolean);
    if (!keys.length) return undefined;
    const lines = ['#cloud-config', 'users:', '  - default', 'ssh_authorized_keys:'];
    for (const k of keys) {
      lines.push(`  - ${String(k).trim()}`);
    }
    return lines.join('\n');
  }

  async createServer(spec) {
    const region = String(spec.location || this.region || 'eu-central-1');
    this.region = region;
    const client = this._ec2Client(region);
    const instanceType = String(spec.serverType || 't3.micro');
    let imageId = String(spec.image || '');
    if (!imageId || imageId === 'ubuntu-22.04' || imageId === 'ubuntu-24.04') {
      const images = await this.listImages();
      const hit =
        images.find((i) => i.id === imageId || i.name === imageId) ||
        images.find((i) => /ubuntu/i.test(i.description || i.name || '')) ||
        images[0];
      if (!hit?.id) {
        throw cloudError(400, 'No Ubuntu AMI found in region', 'validation');
      }
      imageId = hit.id;
    }

    const sgId = await this._ensureSshSecurityGroup(client);
    const userData =
      spec.userData || this._cloudInitFromSshKeys(spec.sshKeys) || undefined;
    const userDataB64 = userData
      ? Buffer.from(userData, 'utf8').toString('base64')
      : undefined;

    const tags = [];
    const name = String(spec.name || 'ec2-server').slice(0, 240);
    tags.push({ Key: 'Name', Value: name });
    tags.push({ Key: 'managed-by', Value: 'dbstorages' });
    if (spec.labels && typeof spec.labels === 'object') {
      for (const [k, v] of Object.entries(spec.labels)) {
        if (!k || k === 'Name') continue;
        tags.push({ Key: String(k).slice(0, 128), Value: String(v ?? '').slice(0, 256) });
      }
    }

    const params = {
      ImageId: imageId,
      InstanceType: instanceType,
      MinCount: 1,
      MaxCount: 1,
      SecurityGroupIds: [sgId],
      TagSpecifications: [
        {
          ResourceType: 'instance',
          Tags: tags,
        },
      ],
    };
    if (userDataB64) params.UserData = userDataB64;

    // Optional: import first SSH public key as KeyName if raw OpenSSH material
    let importedKeyName = null;
    if (Array.isArray(spec.sshKeys) && spec.sshKeys.length && !userDataB64) {
      const material = String(spec.sshKeys[0] || '');
      if (material.startsWith('ssh-') || material.includes('AAA')) {
        importedKeyName = `dbstorages-${Date.now()}`;
        try {
          await this._send(
            client,
            new ImportKeyPairCommand({
              KeyName: importedKeyName,
              PublicKeyMaterial: Buffer.from(material),
            })
          );
          params.KeyName = importedKeyName;
        } catch {
          importedKeyName = null;
        }
      }
    }

    const data = await this._send(client, new RunInstancesCommand(params));
    const inst = data.Instances?.[0];
    if (!inst?.InstanceId) {
      throw cloudError(502, 'AWS RunInstances returned no instance', 'provider_api');
    }

    if (importedKeyName) {
      try {
        await this._send(
          client,
          new DeleteKeyPairCommand({ KeyName: importedKeyName })
        );
      } catch {
        /* best-effort cleanup */
      }
    }

    // Ensure Name tag if RunInstances tag lag
    try {
      await this._send(
        client,
        new CreateTagsCommand({
          Resources: [inst.InstanceId],
          Tags: tags,
        })
      );
    } catch {
      /* ignore */
    }

    return {
      server: this._mapInstance(inst, region),
      action: { id: String(inst.InstanceId), status: 'running' },
      rootPassword: null,
    };
  }

  async deleteServer(externalId) {
    const client = this._ec2Client(this.region);
    await this._send(
      client,
      new TerminateInstancesCommand({ InstanceIds: [String(externalId)] })
    );
    return { ok: true };
  }

  async powerOn(externalId) {
    const client = this._ec2Client(this.region);
    await this._send(
      client,
      new StartInstancesCommand({ InstanceIds: [String(externalId)] })
    );
    return { action: { id: String(externalId), status: 'running' } };
  }

  async powerOff(externalId) {
    const client = this._ec2Client(this.region);
    await this._send(
      client,
      new StopInstancesCommand({ InstanceIds: [String(externalId)] })
    );
    return { action: { id: String(externalId), status: 'success' } };
  }

  async reboot(externalId) {
    const client = this._ec2Client(this.region);
    await this._send(
      client,
      new RebootInstancesCommand({ InstanceIds: [String(externalId)] })
    );
    return { action: { id: String(externalId), status: 'success' } };
  }

  async getServer(externalId) {
    return this._describeInstance(externalId, this.region);
  }

  async listImages() {
    if (!this._configured() && !this._ec2) {
      return [
        {
          id: 'ubuntu-24.04',
          name: 'ubuntu-24.04',
          description: 'Ubuntu 24.04 LTS (resolved at create)',
          osFlavor: 'ubuntu',
          osFamily: 'linux',
          architecture: 'x86',
        },
        {
          id: 'ubuntu-22.04',
          name: 'ubuntu-22.04',
          description: 'Ubuntu 22.04 LTS (resolved at create)',
          osFlavor: 'ubuntu',
          osFamily: 'linux',
          architecture: 'x86',
        },
      ];
    }
    const client = this._ec2Client(this.region);
    const data = await this._send(
      client,
      new DescribeImagesCommand({
        Owners: ['099720109477'],
        Filters: [
          { Name: 'name', Values: ['ubuntu/images/hvm-ssd*/ubuntu-*-amd64-server-*'] },
          { Name: 'state', Values: ['available'] },
          { Name: 'architecture', Values: ['x86_64'] },
        ],
      })
    );
    const images = Array.isArray(data.Images) ? data.Images : [];
    const scored = images
      .map((img) => {
        const name = String(img.Name || '');
        let label = name;
        let sort = 0;
        if (/24\.04/.test(name)) {
          label = 'ubuntu-24.04';
          sort = 2404;
        } else if (/22\.04/.test(name)) {
          label = 'ubuntu-22.04';
          sort = 2204;
        } else if (/20\.04/.test(name)) {
          label = 'ubuntu-20.04';
          sort = 2004;
        } else {
          return null;
        }
        return {
          id: img.ImageId,
          name: label,
          description: img.Description || name,
          osFlavor: 'ubuntu',
          osFamily: 'linux',
          architecture: 'x86',
          creationDate: img.CreationDate || '',
          sort,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        if (b.sort !== a.sort) return b.sort - a.sort;
        return String(b.creationDate).localeCompare(String(a.creationDate));
      });

    const byLabel = new Map();
    for (const img of scored) {
      if (!byLabel.has(img.name)) byLabel.set(img.name, img);
    }
    const list = [...byLabel.values()];
    return list.length
      ? list
      : [
          {
            id: 'ubuntu-24.04',
            name: 'ubuntu-24.04',
            description: 'Ubuntu 24.04 LTS',
            osFlavor: 'ubuntu',
            osFamily: 'linux',
            architecture: 'x86',
          },
        ];
  }

  async listLocations() {
    return getAwsSeedLocations();
  }

  /**
   * Fetch On-Demand Linux hourly USD for an instance type in a region.
   */
  async _fetchHourlyUsd(instanceType, region) {
    const location = pricingLocationForRegion(region || this.region);
    if (!location) return null;
    const client = this._pricingClient();
    const data = await this._send(
      client,
      new GetProductsCommand({
        ServiceCode: 'AmazonEC2',
        Filters: [
          { Type: 'TERM_MATCH', Field: 'instanceType', Value: instanceType },
          { Type: 'TERM_MATCH', Field: 'location', Value: location },
          { Type: 'TERM_MATCH', Field: 'operatingSystem', Value: 'Linux' },
          { Type: 'TERM_MATCH', Field: 'tenancy', Value: 'Shared' },
          { Type: 'TERM_MATCH', Field: 'capacitystatus', Value: 'Used' },
          { Type: 'TERM_MATCH', Field: 'preInstalledSw', Value: 'NA' },
        ],
        MaxResults: 10,
      })
    );
    const priceList = data.PriceList || [];
    for (const raw of priceList) {
      let product;
      try {
        product = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch {
        continue;
      }
      const terms = product?.terms?.OnDemand || {};
      for (const term of Object.values(terms)) {
        const dims = term?.priceDimensions || {};
        for (const dim of Object.values(dims)) {
          const usd = dim?.pricePerUnit?.USD;
          const n = Number(usd);
          if (Number.isFinite(n) && n > 0) return n;
        }
      }
    }
    return null;
  }

  async listServerTypes() {
    const region = this.region || 'eu-central-1';
    const seeds = getAwsSeedServerTypes();
    const out = [];
    for (const seed of seeds) {
      let hourly = seed.priceHourlyUsd;
      if (this._configured() || this._pricing) {
        try {
          const live = await this._fetchHourlyUsd(seed.name, region);
          if (live != null) hourly = live;
        } catch {
          /* keep seed */
        }
      }
      const monthly = hourlyToMonthly(hourly);
      out.push({
        id: seed.name,
        name: seed.name,
        description: seed.description,
        family: seed.family,
        cores: seed.cores,
        memory: seed.memoryGb,
        memoryGb: seed.memoryGb,
        disk: seed.diskGb,
        diskGb: seed.diskGb,
        architecture: seed.architecture,
        cpuKind: seed.cpuKind,
        currency: AWS_CURRENCY,
        priceHourlyUsd: hourly,
        priceProviderMonthly: monthly,
        priceRetailMonthly: applyRetailMarkup(monthly),
        prices: [
          {
            location: region,
            price_monthly: {
              net: monthly != null ? String(monthly) : null,
              gross: monthly != null ? String(monthly) : null,
            },
            price_hourly: {
              net: hourly != null ? String(hourly) : null,
            },
          },
        ],
      });
    }
    return out;
  }

  async listSSHKeys() {
    return [];
  }

  async createSSHKey() {
    throw cloudError(
      501,
      'AWS SSH key import via console not implemented; pass keys at create',
      'not_implemented'
    );
  }

  async deleteSSHKey() {
    throw cloudError(501, 'AWS SSH key delete not implemented', 'not_implemented');
  }
}

module.exports = {
  AwsProvider,
  parseAwsCredentials,
  encodeAwsCredentials,
  mapInstanceState,
  findAwsSeedServerType,
};
