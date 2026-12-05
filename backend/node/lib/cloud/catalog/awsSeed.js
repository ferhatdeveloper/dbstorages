/**
 * Curated AWS EC2 instance types + approximate On-Demand USD list prices.
 * Live Pricing API overrides hourly rates when credentials are present.
 * Monthly = hourly × 730 (AWS convention for display estimates).
 */
const { applyRetailMarkup, hourlyToMonthly, RETAIL_MARKUP } = require('./markup');

const AWS_CURRENCY = 'USD';

/** Popular regions for catalog / wizard */
const AWS_LOCATIONS = [
  {
    id: 'eu-central-1',
    name: 'eu-central-1',
    description: 'Europe (Frankfurt)',
    country: 'DE',
    city: 'Frankfurt',
    networkZone: 'eu',
  },
  {
    id: 'eu-west-1',
    name: 'eu-west-1',
    description: 'Europe (Ireland)',
    country: 'IE',
    city: 'Dublin',
    networkZone: 'eu',
  },
  {
    id: 'us-east-1',
    name: 'us-east-1',
    description: 'US East (N. Virginia)',
    country: 'US',
    city: 'Ashburn',
    networkZone: 'us-east',
  },
  {
    id: 'us-west-2',
    name: 'us-west-2',
    description: 'US West (Oregon)',
    country: 'US',
    city: 'Oregon',
    networkZone: 'us-west',
  },
  {
    id: 'ap-southeast-1',
    name: 'ap-southeast-1',
    description: 'Asia Pacific (Singapore)',
    country: 'SG',
    city: 'Singapore',
    networkZone: 'ap',
  },
];

/**
 * Pricing API location attribute for a region code.
 * @type {Record<string, string>}
 */
const REGION_TO_PRICING_LOCATION = {
  'eu-central-1': 'EU (Frankfurt)',
  'eu-west-1': 'EU (Ireland)',
  'eu-west-2': 'EU (London)',
  'eu-west-3': 'EU (Paris)',
  'eu-north-1': 'EU (Stockholm)',
  'us-east-1': 'US East (N. Virginia)',
  'us-east-2': 'US East (Ohio)',
  'us-west-1': 'US West (N. California)',
  'us-west-2': 'US West (Oregon)',
  'ap-southeast-1': 'Asia Pacific (Singapore)',
  'ap-northeast-1': 'Asia Pacific (Tokyo)',
  'ap-south-1': 'Asia Pacific (Mumbai)',
};

/**
 * @typedef {{
 *   name: string,
 *   description: string,
 *   family: string,
 *   cpuKind: 'shared'|'dedicated',
 *   architecture: string,
 *   cores: number,
 *   memoryGb: number,
 *   diskGb: number,
 *   priceHourlyUsd: number,
 *   popular?: boolean,
 *   useCaseHint?: string,
 *   descriptionTr?: string
 * }} AwsSeedType
 */

/** @type {AwsSeedType[]} */
const AWS_SERVER_TYPES = [
  {
    name: 't3.micro',
    description: 't3.micro',
    family: 't3',
    cpuKind: 'shared',
    architecture: 'x86',
    cores: 2,
    memoryGb: 1,
    diskGb: 8,
    priceHourlyUsd: 0.0104,
    popular: true,
    useCaseHint: 'Küçük staging / deneme',
    descriptionTr: 'Burstable genel amaç; düşük maliyetli giriş.',
  },
  {
    name: 't3.small',
    description: 't3.small',
    family: 't3',
    cpuKind: 'shared',
    architecture: 'x86',
    cores: 2,
    memoryGb: 2,
    diskGb: 8,
    priceHourlyUsd: 0.0208,
    popular: true,
    useCaseHint: 'Küçük web / API',
  },
  {
    name: 't3.medium',
    description: 't3.medium',
    family: 't3',
    cpuKind: 'shared',
    architecture: 'x86',
    cores: 2,
    memoryGb: 4,
    diskGb: 8,
    priceHourlyUsd: 0.0416,
    popular: true,
    useCaseHint: 'Orta web / container',
  },
  {
    name: 't3.large',
    description: 't3.large',
    family: 't3',
    cpuKind: 'shared',
    architecture: 'x86',
    cores: 2,
    memoryGb: 8,
    diskGb: 8,
    priceHourlyUsd: 0.0832,
    useCaseHint: 'Daha fazla bellekli genel amaç',
  },
  {
    name: 't3a.micro',
    description: 't3a.micro',
    family: 't3a',
    cpuKind: 'shared',
    architecture: 'x86',
    cores: 2,
    memoryGb: 1,
    diskGb: 8,
    priceHourlyUsd: 0.0094,
    popular: true,
    useCaseHint: 'AMD burstable, daha ucuz micro',
  },
  {
    name: 't3a.small',
    description: 't3a.small',
    family: 't3a',
    cpuKind: 'shared',
    architecture: 'x86',
    cores: 2,
    memoryGb: 2,
    diskGb: 8,
    priceHourlyUsd: 0.0188,
  },
  {
    name: 't3a.medium',
    description: 't3a.medium',
    family: 't3a',
    cpuKind: 'shared',
    architecture: 'x86',
    cores: 2,
    memoryGb: 4,
    diskGb: 8,
    priceHourlyUsd: 0.0376,
  },
  {
    name: 'm6i.large',
    description: 'm6i.large',
    family: 'm6i',
    cpuKind: 'dedicated',
    architecture: 'x86',
    cores: 2,
    memoryGb: 8,
    diskGb: 0,
    priceHourlyUsd: 0.096,
    popular: true,
    useCaseHint: 'Genel amaçlı üretim',
  },
  {
    name: 'm6i.xlarge',
    description: 'm6i.xlarge',
    family: 'm6i',
    cpuKind: 'dedicated',
    architecture: 'x86',
    cores: 4,
    memoryGb: 16,
    diskGb: 0,
    priceHourlyUsd: 0.192,
  },
  {
    name: 'c6i.large',
    description: 'c6i.large',
    family: 'c6i',
    cpuKind: 'dedicated',
    architecture: 'x86',
    cores: 2,
    memoryGb: 4,
    diskGb: 0,
    priceHourlyUsd: 0.085,
    popular: true,
    useCaseHint: 'CPU yoğun iş yükü',
  },
  {
    name: 'c6i.xlarge',
    description: 'c6i.xlarge',
    family: 'c6i',
    cpuKind: 'dedicated',
    architecture: 'x86',
    cores: 4,
    memoryGb: 8,
    diskGb: 0,
    priceHourlyUsd: 0.17,
  },
  {
    name: 'r6i.large',
    description: 'r6i.large',
    family: 'r6i',
    cpuKind: 'dedicated',
    architecture: 'x86',
    cores: 2,
    memoryGb: 16,
    diskGb: 0,
    priceHourlyUsd: 0.126,
    useCaseHint: 'Bellek yoğun / DB',
  },
  {
    name: 'r6i.xlarge',
    description: 'r6i.xlarge',
    family: 'r6i',
    cpuKind: 'dedicated',
    architecture: 'x86',
    cores: 4,
    memoryGb: 32,
    diskGb: 0,
    priceHourlyUsd: 0.252,
  },
];

function withAwsRetail(server) {
  const monthly = hourlyToMonthly(server.priceHourlyUsd);
  return {
    id: server.name,
    name: server.name,
    description: server.description,
    family: server.family,
    descriptionTr: server.descriptionTr || null,
    useCaseHint: server.useCaseHint || null,
    cpuKind: server.cpuKind,
    architecture: server.architecture,
    cores: server.cores,
    memory: server.memoryGb,
    memoryGb: server.memoryGb,
    disk: server.diskGb,
    diskGb: server.diskGb,
    popular: !!server.popular,
    currency: AWS_CURRENCY,
    priceHourlyUsd: server.priceHourlyUsd,
    priceProviderMonthly: monthly,
    priceRetailMonthly: applyRetailMarkup(monthly),
    markup: RETAIL_MARKUP,
  };
}

function getAwsSeedServerTypes({ popularOnly = false } = {}) {
  const list = AWS_SERVER_TYPES.map(withAwsRetail);
  return popularOnly ? list.filter((s) => s.popular) : list;
}

function findAwsSeedServerType(name) {
  if (!name) return null;
  const key = String(name).toLowerCase();
  const raw = AWS_SERVER_TYPES.find((s) => s.name === key);
  return raw ? withAwsRetail(raw) : null;
}

function getAwsSeedLocations() {
  return AWS_LOCATIONS.map((l) => ({ ...l }));
}

function pricingLocationForRegion(region) {
  const r = String(region || '').toLowerCase();
  return REGION_TO_PRICING_LOCATION[r] || null;
}

module.exports = {
  AWS_CURRENCY,
  AWS_LOCATIONS,
  AWS_SERVER_TYPES,
  REGION_TO_PRICING_LOCATION,
  getAwsSeedServerTypes,
  findAwsSeedServerType,
  getAwsSeedLocations,
  pricingLocationForRegion,
  withAwsRetail,
};
