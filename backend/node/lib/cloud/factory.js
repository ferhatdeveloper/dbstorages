/**
 * Resolve CloudProvider implementation from providers.slug.
 * CloudService never imports vendor modules directly.
 */
const { HetznerProvider } = require('./providers/hetzner');
const { ManagedCloudProvider } = require('./providers/managed');
const { HostingerProvider } = require('./providers/hostinger');
const { AwsProvider, parseAwsCredentials } = require('./providers/aws');
const { cloudError } = require('./errors');

const DRIVERS = {
  hetzner: HetznerProvider,
  managed: ManagedCloudProvider,
  hostinger: HostingerProvider,
  aws: AwsProvider,
  // Deprecated alias — migrate cloud_providers.slug mock → managed
  mock: ManagedCloudProvider,
};

const PUBLIC_SLUGS = ['hetzner', 'managed', 'hostinger', 'aws'];

function createProviderFromRow(row, { decryptedApiKey } = {}) {
  const slug = String(row?.slug || '')
    .toLowerCase()
    .trim();
  const Driver = DRIVERS[slug];
  if (!Driver) {
    throw cloudError(
      400,
      `Unknown cloud provider slug: ${slug}`,
      'unknown_provider'
    );
  }
  if (slug === 'managed' || slug === 'mock') {
    return new Driver();
  }
  // Per-row encrypted key preferred; env default only for known driver slug.
  let token = decryptedApiKey || '';
  if (!token && slug === 'hetzner') {
    token = process.env.HETZNER_API_TOKEN || '';
  }
  if (!token && slug === 'hostinger') {
    token = process.env.HOSTINGER_API_TOKEN || '';
  }
  if (slug === 'aws') {
    const cfg = row?.config && typeof row.config === 'object' ? row.config : {};
    const region =
      cfg.defaultRegion ||
      cfg.region ||
      cfg.baseUrl ||
      process.env.AWS_DEFAULT_REGION ||
      'eu-central-1';
    let accessKeyId = cfg.accessKeyId || '';
    let secretAccessKey = '';
    if (token) {
      const parsed = parseAwsCredentials(token);
      if (parsed) {
        accessKeyId = parsed.accessKeyId;
        secretAccessKey = parsed.secretAccessKey;
      } else if (!accessKeyId) {
        // treat whole token as secret when accessKeyId is in config
        secretAccessKey = token;
      }
    }
    if (!accessKeyId) accessKeyId = process.env.AWS_ACCESS_KEY_ID || '';
    if (!secretAccessKey) {
      secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || '';
    }
    return new Driver({
      accessKeyId,
      secretAccessKey,
      region: String(region).replace(/^https?:\/\//, '').split('/')[0] || region,
      defaultRegion: region,
    });
  }
  return new Driver({
    apiToken: token,
    baseUrl: row?.config?.baseUrl,
  });
}

function listSupportedSlugs() {
  return [...PUBLIC_SLUGS];
}

module.exports = {
  createProviderFromRow,
  listSupportedSlugs,
  DRIVERS,
};
