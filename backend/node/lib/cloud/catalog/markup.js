/**
 * Retail markup over upstream list prices.
 * Default catalog currency EUR (Hetzner); AWS uses USD via enrich currency field.
 * retailPrice = round(providerPrice * RETAIL_MARKUP, 2)
 */
const RETAIL_MARKUP = 1.2;
const CURRENCY = 'EUR';
/** Hours/month for On-Demand display estimates (AWS convention). */
const HOURS_PER_MONTH = 730;

/**
 * @param {number|string|null|undefined} providerPrice
 * @returns {number|null}
 */
function applyRetailMarkup(providerPrice) {
  if (providerPrice == null || providerPrice === '') return null;
  const n = Number(providerPrice);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * RETAIL_MARKUP * 100) / 100;
}

/**
 * Convert On-Demand hourly USD to estimated monthly.
 * @param {number|string|null|undefined} hourly
 * @returns {number|null}
 */
function hourlyToMonthly(hourly) {
  if (hourly == null || hourly === '') return null;
  const n = Number(hourly);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * HOURS_PER_MONTH * 10000) / 10000;
}

/**
 * Parse Hetzner-style monthly price from a server_type.prices entry.
 * Prefers net monthly; falls back to gross.
 * @param {object|null|undefined} priceEntry
 * @returns {number|null}
 */
function extractMonthlyNet(priceEntry) {
  if (!priceEntry) return null;
  const monthly = priceEntry.price_monthly || priceEntry.monthly || {};
  const raw = monthly.net ?? monthly.gross ?? priceEntry.price_monthly_net;
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Pick a representative monthly provider price from prices[] array.
 * Prefers preferredLocation, then EU Hetzner locs / common AWS regions, else first.
 * @param {Array|null|undefined} prices
 * @param {string} [preferredLocation]
 * @returns {number|null}
 */
function pickProviderMonthly(prices, preferredLocation) {
  if (!Array.isArray(prices) || !prices.length) return null;
  const prefer = preferredLocation || 'nbg1';
  const preferred = [
    prefer,
    'nbg1',
    'fsn1',
    'hel1',
    'eu-central-1',
    'eu-west-1',
    'us-east-1',
    'any',
  ];
  let match = null;
  for (const loc of preferred) {
    match = prices.find((p) => p.location === loc);
    if (match) break;
  }
  if (!match) match = prices[0];
  return extractMonthlyNet(match);
}

module.exports = {
  RETAIL_MARKUP,
  CURRENCY,
  HOURS_PER_MONTH,
  applyRetailMarkup,
  hourlyToMonthly,
  extractMonthlyNet,
  pickProviderMonthly,
};
