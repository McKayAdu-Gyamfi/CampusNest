// Checks the server's settings. In production a wrong or missing setting stops the server from
// starting (a clear message beats a half-working deployment). In development the same findings
// are only warnings. Messages name settings, never their values.

const PLACEHOLDER = /^(changeme|change-me|change_me|your[-_ ]|example|xxx+|todo|placeholder|secret$|password$|test$)/i;

const isHttps = (value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

const hostOf = (value) => {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
};

/** @returns {string[]} the allowed browser origins, from CORS_ORIGIN (comma separated). */
export function parseOrigins(raw, fallback = "http://localhost:5173") {
  return (raw || fallback)
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

/**
 * The number of reverse proxies in front of the server, or null if it was not set.
 * 0 means the server is reached directly. Throws on a value that is not a whole number.
 */
export function parseTrustProxy(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const value = String(raw).trim();
  if (!/^\d+$/.test(value)) throw new Error("TRUST_PROXY must be a whole number of proxies (0 for none)");
  return Number(value);
}

/**
 * @param {Record<string, string | undefined>} env
 * @returns {{ errors: string[], warnings: string[], production: boolean }}
 *   errors stop a production start; in development they are shown as warnings.
 */
export function validateEnv(env = process.env) {
  const production = env.NODE_ENV === "production";
  const errors = [];
  const warnings = [];
  const fail = (msg) => errors.push(msg);
  const warn = (msg) => warnings.push(msg);

  if (!env.NODE_ENV) warn("NODE_ENV is not set, so the server runs in development mode (set NODE_ENV=production on a live host)");

  const strongSecret = (name) => {
    const value = env[name];
    if (!value) return fail(`${name} is not set`);
    if (value.length < 32) fail(`${name} is too short (use at least 32 random characters, for example from \`openssl rand -hex 32\`)`);
    else if (PLACEHOLDER.test(value)) fail(`${name} looks like a placeholder`);
  };

  // Convex
  if (!env.CONVEX_URL) fail("CONVEX_URL is not set");
  else if (production && !isHttps(env.CONVEX_URL)) fail("CONVEX_URL must be an https address");
  strongSecret("CONVEX_ADAPTER_SECRET");

  // Sessions
  strongSecret("BETTER_AUTH_SECRET");
  if (!env.BETTER_AUTH_URL) fail("BETTER_AUTH_URL is not set (the public address of this API)");
  else if (production && !isHttps(env.BETTER_AUTH_URL)) fail("BETTER_AUTH_URL must be an https address");

  // Browser origins
  const origins = parseOrigins(env.CORS_ORIGIN, "");
  if (production && origins.length === 0) fail("CORS_ORIGIN is not set (the web app's address, https)");
  for (const origin of origins) {
    if (origin === "*") fail("CORS_ORIGIN must list exact origins, not *");
    else if (!hostOf(origin)) fail(`CORS_ORIGIN has an entry that is not an address: "${origin}"`);
    else if (production && !isHttps(origin)) fail(`CORS_ORIGIN entry "${origin}" must be https in production`);
    else if (production && ["localhost", "127.0.0.1", "[::1]"].includes(hostOf(origin))) fail(`CORS_ORIGIN entry "${origin}" is a local address`);
    else if (new URL(origin).pathname !== "/") fail(`CORS_ORIGIN entry "${origin}" must be an origin only, without a path`);
  }
  if (env.CLIENT_URL && production && !isHttps(env.CLIENT_URL)) fail("CLIENT_URL must be an https address");

  // Reverse proxy
  let hops = null;
  try {
    hops = parseTrustProxy(env.TRUST_PROXY);
  } catch (e) {
    fail(e.message);
  }
  if (production && hops === null && !errors.some((e) => e.startsWith("TRUST_PROXY"))) {
    fail("TRUST_PROXY is not set (the number of reverse proxies in front of this server; 0 if none). Rate limits depend on it");
  }

  // Cookie domain
  if (env.COOKIE_DOMAIN) {
    const domain = env.COOKIE_DOMAIN.replace(/^\./, "");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
      fail("COOKIE_DOMAIN must be a bare domain such as example.com (no scheme, no path)");
    } else {
      const apiHost = hostOf(env.BETTER_AUTH_URL || "");
      if (apiHost && apiHost !== domain && !apiHost.endsWith(`.${domain}`)) fail("COOKIE_DOMAIN must contain the host of BETTER_AUTH_URL, or browsers will reject the cookie");
      for (const origin of origins) {
        const host = hostOf(origin);
        if (host && host !== domain && !host.endsWith(`.${domain}`)) warn(`CORS_ORIGIN entry "${origin}" is outside COOKIE_DOMAIN, so the session cookie will not be sent to the API from there`);
      }
    }
  }

  // Payments
  if (production && !env.PAYSTACK_SECRET_KEY) fail("PAYSTACK_SECRET_KEY is not set");
  if (production && env.PAYSTACK_SECRET_KEY && !env.PAYSTACK_SECRET_KEY.startsWith("sk_live_")) {
    warn("PAYSTACK_SECRET_KEY is not a live key; real payments will not work");
  }

  // Email
  if (!env.SMTP_HOST) warn(production ? "SMTP_HOST is not set: no email (verification, reset, receipts) will be delivered" : "SMTP_HOST is not set: emails are printed in this console instead of being sent");
  if (env.SMTP_HOST && !env.MAIL_FROM) warn("MAIL_FROM is not set; the default sender address will be used");

  // Panorama service
  if (Boolean(env.PANO_API_URL) !== Boolean(env.PANO_API_KEY)) warn("PANO_API_URL and PANO_API_KEY must both be set to use the tour service");

  if (env.LOG_LEVEL && !["fatal", "error", "warn", "info", "debug", "trace", "silent"].includes(env.LOG_LEVEL)) {
    warn(`LOG_LEVEL "${env.LOG_LEVEL}" is not a known level; "info" is used`);
  }

  return { errors, warnings, production };
}
