import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import express from "express";
import request from "supertest";
import { logger, httpLogger, logFor, scrub, safePath } from "../src/config/logger.js";

const SECRET = "s3cr3t-value-that-must-never-be-logged-0123456789";

let lines;
let writeSpy;
let previousLevel;
let previousSecret;

beforeEach(() => {
  lines = [];
  previousLevel = logger.level;
  previousSecret = process.env.CONVEX_ADAPTER_SECRET;
  process.env.CONVEX_ADAPTER_SECRET = SECRET;
  logger.level = "info";
  writeSpy = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    lines.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  writeSpy.mockRestore();
  logger.level = previousLevel;
  if (previousSecret === undefined) delete process.env.CONVEX_ADAPTER_SECRET;
  else process.env.CONVEX_ADAPTER_SECRET = previousSecret;
});

const output = () => lines.join("");
const parsed = () => lines.filter((l) => l.trim().startsWith("{")).map((l) => JSON.parse(l));

function buildApp() {
  const app = express();
  app.use(httpLogger);
  app.get("/api/ok", (req, res) => res.json({ ok: true }));
  app.get("/api/boom", (req, res) => {
    // what a Convex argument error looks like: the message echoes the arguments, secret included
    const err = new Error(`ArgumentValidationError: got {"secret":"${SECRET}","email":"person@school.edu.gh"}`);
    logFor(req).error({ err }, "unhandled error");
    res.status(500).json({ success: false });
  });
  return app;
}

describe("scrub", () => {
  it("removes the value of a known secret", () => {
    expect(scrub(`before ${SECRET} after`)).toBe("before [redacted] after");
  });

  it("leaves text alone when it holds no secret", () => {
    expect(scrub("nothing to hide")).toBe("nothing to hide");
  });

  it("ignores very short secret values", () => {
    process.env.CONVEX_ADAPTER_SECRET = "abc";
    expect(scrub("abc stays")).toBe("abc stays");
  });
});

describe("safePath", () => {
  it("drops the query string", () => {
    expect(safePath("/api/auth/verify-email?token=abc.def.ghi&callbackURL=x")).toBe("/api/auth/verify-email");
  });

  it("masks the token in a password reset link", () => {
    expect(safePath("/api/auth/reset-password/abcDEF123?callbackURL=x")).toBe("/api/auth/reset-password/:token");
  });

  it("keeps ordinary paths", () => {
    expect(safePath("/api/hostels/abc123")).toBe("/api/hostels/abc123");
  });
});

describe("access log", () => {
  it("writes one structured line per request with a request id, also sent back in X-Request-Id", async () => {
    const res = await request(buildApp()).get("/api/ok");
    const header = res.headers["x-request-id"];
    expect(header).toMatch(/^[A-Za-z0-9._-]{8,64}$/);

    const entries = parsed();
    expect(entries).toHaveLength(1);
    expect(entries[0].req.id).toBe(header);
    expect(entries[0].req.method).toBe("GET");
    expect(entries[0].req.path).toBe("/api/ok");
    expect(entries[0].res.status).toBe(200);
    expect(typeof entries[0].responseTime).toBe("number");
    expect(entries[0].level).toBe(30);
  });

  it("names the full path in the message, even inside a mounted router", async () => {
    const app = express();
    app.use(httpLogger);
    const router = express.Router();
    router.get("/things", (req, res) => res.json({ ok: true }));
    app.use("/api", router);
    await request(app).get("/api/things?x=1");
    expect(parsed()[0].msg).toBe("GET /api/things 200");
    expect(parsed()[0].req.path).toBe("/api/things");
  });

  it("reuses a sane incoming request id and replaces a hostile one", async () => {
    const good = await request(buildApp()).get("/api/ok").set("X-Request-Id", "trace-abcdef123456");
    expect(good.headers["x-request-id"]).toBe("trace-abcdef123456");

    const bad = await request(buildApp()).get("/api/ok").set("X-Request-Id", "bad id with spaces\"{}");
    expect(bad.headers["x-request-id"]).not.toContain(" ");
    expect(bad.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("never logs the query string, cookies or authorization headers", async () => {
    await request(buildApp())
      .get("/api/ok?token=query-token-123&email=person@school.edu.gh")
      .set("Cookie", "better-auth.session_token=cookie-value-999")
      .set("Authorization", "Bearer bearer-value-888");

    const text = output();
    expect(text).not.toContain("query-token-123");
    expect(text).not.toContain("person@school.edu.gh");
    expect(text).not.toContain("cookie-value-999");
    expect(text).not.toContain("bearer-value-888");
  });

  it("logs client errors as warnings and server errors as errors", async () => {
    const app = buildApp();
    app.get("/api/missing", (req, res) => res.status(404).json({}));
    await request(app).get("/api/missing");
    expect(parsed()[0].level).toBe(40);
  });
});

describe("secrets never reach the log", () => {
  it("scrubs the adapter secret out of an error message", async () => {
    await request(buildApp()).get("/api/boom");
    const text = output();
    expect(text).toContain("unhandled error");
    expect(text).not.toContain(SECRET);
    expect(text).toContain("[redacted]");
  });

  it("scrubs the secret from a log call made outside a request too", () => {
    logger.error({ detail: `key=${SECRET}` }, "background job failed");
    expect(output()).not.toContain(SECRET);
  });

  it("censors fields with well-known names", () => {
    logger.info({ user: { email: "person@school.edu.gh", password: "hunter22", token: "tok-123456789" } }, "profile update");
    const text = output();
    expect(text).not.toContain("person@school.edu.gh");
    expect(text).not.toContain("hunter22");
    expect(text).not.toContain("tok-123456789");
  });
});
