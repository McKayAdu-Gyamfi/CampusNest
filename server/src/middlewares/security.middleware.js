import { logFor } from "../config/logger.js";

/**
 * Makes the address the rest of the app (and better-auth) sees one the visitor cannot choose.
 *
 * Express works out req.ip from the connection and, only for the number of proxies we trust
 * (TRUST_PROXY), from X-Forwarded-For. better-auth instead reads the FIRST entry of that header,
 * which is whatever the visitor sent. Overwriting the header with req.ip gives both the same,
 * trusted answer, so the limiters and the stored session address cannot be forged.
 */
export function trustedClientAddress(req, _res, next) {
  const ip = req.ip ? req.ip.replace(/^::ffff:/, "") : null;
  if (ip) req.headers["x-forwarded-for"] = ip;
  else delete req.headers["x-forwarded-for"];
  next();
}

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Refuses a state-changing request that comes from a web page on an origin we do not list.
 * Browsers always send Origin on such requests. This matters because a session cookie shared across
 * subdomains is also sent from a sibling subdomain, which CORS alone does not stop (CORS only hides
 * the response). Requests with no Origin (server to server, for example a payment webhook) pass.
 */
export function requireTrustedOrigin(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && STATE_CHANGING.has(req.method) && !allowed.has(origin)) {
      logFor(req).warn({ origin }, "request from an origin that is not allowed");
      return res.status(403).json({ success: false, code: "ORIGIN_NOT_ALLOWED", message: "This request is not allowed from here." });
    }
    next();
  };
}
