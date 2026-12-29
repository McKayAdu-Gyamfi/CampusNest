import { randomUUID } from "node:crypto";
import pino from "pino";
import pinoHttp from "pino-http";

// One structured logger for the whole server.
//  - production: one JSON line per event on stdout (what a host's log viewer expects)
//  - development in a terminal: readable single-line output (pino-pretty, a dev-only dependency)
//  - tests: silent unless LOG_LEVEL is set
//
// Nothing personal or secret may reach a log line. That is enforced in three layers:
//  1. the request serializer only ever outputs id, method, path, ip and status (no headers, no query string);
//  2. a redaction list censors well-known field names;
//  3. every finished line is scrubbed of the actual values of the server's secrets, so even an
//     error message that echoes them (a Convex argument error does) cannot leak them.

const isProduction = process.env.NODE_ENV === "production";
const isTest = Boolean(process.env.VITEST) || process.env.NODE_ENV === "test";

// Environment variables whose values must never appear in output.
const SECRET_ENV_KEYS = [
  "CONVEX_ADAPTER_SECRET",
  "BETTER_AUTH_SECRET",
  "PAYSTACK_SECRET_KEY",
  "SMTP_PASS",
  "PANO_API_KEY",
  "PANO_CONVEX_SECRET",
];

/** Replaces every occurrence of a secret's value with a marker. Short values are ignored (too many false hits). */
export function scrub(text, env = process.env) {
  let out = text;
  for (const key of SECRET_ENV_KEYS) {
    const value = env[key];
    if (typeof value === "string" && value.length >= 8 && out.includes(value)) {
      out = out.split(value).join("[redacted]");
    }
  }
  return out;
}

/**
 * The path of a request URL that is safe to log: no query string (verification and reset links
 * carry their token there) and no token segment (the reset link carries it in the path).
 */
export function safePath(url = "") {
  const path = String(url).split("?")[0];
  return path.replace(/(\/reset-password\/)[^/]+/i, "$1:token");
}

function buildLevel() {
  if (process.env.LOG_LEVEL) return process.env.LOG_LEVEL;
  return isTest ? "silent" : "info";
}

// pino-pretty is only installed in development; production never loads it.
async function openOutput() {
  const wantsPretty = !isProduction && !isTest && process.stdout.isTTY;
  if (wantsPretty) {
    try {
      const { default: pretty } = await import("pino-pretty");
      return pretty({ colorize: true, ignore: "pid,hostname,service", translateTime: "SYS:HH:MM:ss", sync: true });
    } catch {
      // not installed: fall back to JSON lines
    }
  }
  return process.stdout;
}

const output = await openOutput();

// pino accepts any object with a write method as its destination.
const destination = {
  write(line) {
    output.write(scrub(line));
  },
};

export const logger = pino(
  {
    level: buildLevel(),
    base: { service: "campusnest-api" },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        "req.headers.cookie",
        "req.headers.authorization",
        "res.headers['set-cookie']",
        "*.password",
        "*.newPassword",
        "*.token",
        "*.secret",
        "*.email",
        "*.authorization",
        "*.cookie",
      ],
      censor: "[redacted]",
    },
    serializers: { err: pino.stdSerializers.err },
  },
  destination
);

/** The logger bound to a request (carries the request id), or the global one outside a request. */
export const logFor = (req) => req?.log ?? logger;

const VALID_INCOMING_ID = /^[A-Za-z0-9._-]{8,64}$/;

// One access line per request, a request id on every request, returned to the caller in X-Request-Id.
export const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const incoming = req.headers["x-request-id"];
    const id = typeof incoming === "string" && VALID_INCOMING_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader("X-Request-Id", id);
    return id;
  },
  serializers: {
    req: (req) => ({ id: req.id, method: req.method, path: safePath(req.url), ip: req.raw?.ip ?? req.remoteAddress }),
    res: (res) => ({ status: res.statusCode }),
  },
  customLogLevel: (req, res, err) => {
    if (err || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    return "info";
  },
  // originalUrl: inside a mounted router Express rewrites req.url to be relative to the mount point.
  customSuccessMessage: (req, res) => `${req.method} ${safePath(req.originalUrl || req.url)} ${res.statusCode}`,
  customErrorMessage: (req, res) => `${req.method} ${safePath(req.originalUrl || req.url)} ${res.statusCode}`,
  customProps: (req) => (req.user?.id ? { userId: req.user.id } : {}),
});
