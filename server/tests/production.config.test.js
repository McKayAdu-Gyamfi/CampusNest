// "Production-like" tests: the app is started the way it will run on the real hosts, with
// NODE_ENV=production, https addresses, a shared cookie domain and a proxy in front. They check what
// a browser would see: cookie attributes, CORS answers, and per-visitor rate limits that cannot be
// forged. What genuinely needs the real domains is listed in docs/post-deployment-verification.md.
import { describe, it, expect, vi, afterAll } from "vitest";
import request from "supertest";

const ORIGIN = "https://app.kayacampus.example";

const saved = vi.hoisted(() => {
  const previous = { ...process.env };
  process.env.NODE_ENV = "production";
  // vitest sets TEST=true, which makes better-auth believe it is in a test run and relax its own
  // checks (callback URL validation among them). These tests are meant to behave like production.
  delete process.env.TEST;
  process.env.BETTER_AUTH_URL = "https://api.kayacampus.example";
  process.env.BETTER_AUTH_SECRET = "Prod-like-secret-for-tests-0123456789abcdef";
  process.env.CORS_ORIGIN = "https://app.kayacampus.example";
  process.env.COOKIE_DOMAIN = "kayacampus.example";
  process.env.TRUST_PROXY = "1";
  return previous;
});

// better-auth runs against an in-memory database, so nothing reaches Convex.
vi.mock("../auth-convex-adapter.js", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const db = { user: [], session: [], account: [], verification: [] };
  return { convexAdapter: () => memoryAdapter(db), __db: db };
});
const mails = vi.hoisted(() => []);
vi.mock("../src/utils/mailer.js", async (importOriginal) => ({
  ...(await importOriginal()),
  sendMail: vi.fn(async (mail) => {
    mails.push(mail);
    return { sent: false };
  }),
}));
vi.mock("../src/config/convexClient.js", () => ({
  cq: vi.fn(async () => ({ suspended: false })),
  cm: vi.fn(async () => ({})),
  ca: vi.fn(async () => ({})),
}));

const { createApp } = await import("../src/app.js");
const { auth } = await import("../auth.js");
const { __db } = await import("../auth-convex-adapter.js");

afterAll(() => {
  process.env = saved;
});

const app = createApp({ trustProxy: 1, origins: [ORIGIN] });

async function newAccount(email = `person${Math.random().toString(36).slice(2)}@st.school.edu.gh`) {
  await auth.api.signUpEmail({ body: { email, password: "correct-horse-battery", name: "Test Person" } });
  return email;
}

const signIn = (email, password = "correct-horse-battery") =>
  request(app).post("/api/auth/sign-in/email").set("Origin", ORIGIN).set("X-Forwarded-For", "203.0.113.50").send({ email, password, portal: "student" });

describe("session cookie", () => {
  it("is Secure, HttpOnly, SameSite=Lax, __Secure- prefixed and shared across the cookie domain", async () => {
    const res = await signIn(await newAccount());
    expect(res.status).toBe(200);
    const cookie = res.headers["set-cookie"].find((c) => c.includes("session_token"));
    expect(cookie).toMatch(/^__Secure-better-auth\.session_token=/);
    expect(cookie).toMatch(/;\s*Secure/i);
    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*SameSite=Lax/i);
    expect(cookie).toMatch(/;\s*Domain=kayacampus\.example/i);
    expect(cookie).toMatch(/;\s*Path=\//i);
    // 7 days
    expect(cookie).toMatch(/Max-Age=604800/i);
  });

  it("is cleared on sign-out with the same scope", async () => {
    const signedIn = await signIn(await newAccount());
    const cookie = signedIn.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ");
    const out = await request(app).post("/api/auth/sign-out").set("Origin", ORIGIN).set("Cookie", cookie).send({});
    expect(out.status).toBe(200);
    const cleared = out.headers["set-cookie"].find((c) => c.includes("session_token"));
    expect(cleared).toMatch(/Max-Age=0/i);
    expect(cleared).toMatch(/;\s*Domain=kayacampus\.example/i);
  });

  it("is refused on a wrong password and sets no cookie", async () => {
    const res = await signIn(await newAccount(), "not-the-password");
    expect(res.status).toBe(401);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });
});

describe("CORS", () => {
  it("answers the preflight for the web app's origin with credentials allowed", async () => {
    const res = await request(app)
      .options("/api/auth/sign-in/email")
      .set("Origin", ORIGIN)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type");
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(ORIGIN);
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
    expect(res.headers["access-control-allow-headers"]).toMatch(/content-type/i);
    expect(res.headers.vary).toMatch(/Origin/);
  });

  it("gives no CORS headers to any other origin", async () => {
    for (const origin of ["https://evil.example", "http://app.kayacampus.example", "https://app.kayacampus.example.evil.example", "null"]) {
      const res = await request(app)
        .options("/api/auth/sign-in/email")
        .set("Origin", origin)
        .set("Access-Control-Request-Method", "POST");
      // Without Access-Control-Allow-Origin a browser refuses to share the response, whatever else is sent.
      expect(res.headers["access-control-allow-origin"], origin).toBeUndefined();
    }
  });

  it("lets the web app read the request id", async () => {
    const res = await request(app).get("/api/hostels").set("Origin", ORIGIN);
    expect(res.headers["access-control-expose-headers"]).toMatch(/X-Request-Id/i);
    expect(res.headers["x-request-id"]).toBeTruthy();
  });
});

describe("origin guard on state-changing requests", () => {
  it("refuses a POST from a page on an unlisted origin, even a sibling subdomain", async () => {
    for (const origin of ["https://evil.example", "https://blog.kayacampus.example"]) {
      const res = await request(app).post("/api/auth/sign-in/email").set("Origin", origin).send({ email: "a@b.c", password: "x", portal: "student" });
      expect(res.status, origin).toBe(403);
      expect(res.body.code).toBe("ORIGIN_NOT_ALLOWED");
      expect(res.headers["set-cookie"]).toBeUndefined();
    }
  });

  it("lets the listed origin and origin-less (server to server) requests through", async () => {
    const listed = await request(app).post("/api/auth/sign-in/email").set("Origin", ORIGIN).send({ email: "nobody@st.school.edu.gh", password: "whatever-123", portal: "student" });
    expect(listed.status).not.toBe(403);
    const direct = await request(app).post("/api/auth/sign-in/email").send({ email: "nobody@st.school.edu.gh", password: "whatever-123", portal: "student" });
    expect(direct.status).not.toBe(403);
  });

  it("does not block reads", async () => {
    const res = await request(app).get("/api/hostels").set("Origin", "https://evil.example");
    expect(res.status).not.toBe(403);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("client address", () => {
  it("stores the trusted address on the session, not a forged one", async () => {
    const email = await newAccount();
    // one trusted proxy: the proxy appended the real address (203.0.113.77); the left part is forged
    const res = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", ORIGIN)
      .set("X-Forwarded-For", "6.6.6.6, 203.0.113.77")
      .send({ email, password: "correct-horse-battery", portal: "student" });
    expect(res.status).toBe(200);
    const sessions = __db.session;
    expect(sessions.at(-1).ipAddress).toBe("203.0.113.77");
  });
});

describe("rate limits follow the visitor, not the header", () => {
  const attempt = (application, forwarded) =>
    request(application)
      .post("/api/auth/sign-in/email")
      .set("Origin", ORIGIN)
      .set("X-Forwarded-For", forwarded)
      .send({ email: "nobody@st.school.edu.gh", password: "wrong-password-1", portal: "student" });

  it("with one trusted proxy, forging the left part of X-Forwarded-For does not reset the limit", async () => {
    const results = [];
    for (let i = 0; i < 12; i += 1) results.push((await attempt(app, `10.0.0.${i}, 203.0.113.9`)).status);
    expect(results.slice(0, 10).every((s) => s !== 429)).toBe(true);
    expect(results[10]).toBe(429);
    expect(results[11]).toBe(429);
  });

  it("with one trusted proxy, a different real visitor has their own allowance", async () => {
    const other = await attempt(app, "10.0.0.1, 203.0.113.10");
    expect(other.status).not.toBe(429);
  });

  it("with no proxy, the header is ignored entirely: everyone arrives from the connection's address", async () => {
    const direct = createApp({ trustProxy: 0, origins: [ORIGIN] });
    const results = [];
    for (let i = 0; i < 12; i += 1) results.push((await attempt(direct, `198.51.100.${i}`)).status);
    // all twelve share the test connection's address, which the earlier tests already used for other
    // requests, so the limit is hit by the 11th at the latest and forged addresses never help
    expect(results.at(-1)).toBe(429);
    expect(results.filter((s) => s === 429).length).toBeGreaterThanOrEqual(2);
  });
});

describe("email verification link", () => {
  const verifyPath = async () => {
    const email = `verify${Math.random().toString(36).slice(2)}@st.school.edu.gh`;
    const res = await request(app).post("/api/auth/sign-up/email").set("Origin", ORIGIN).set("X-Forwarded-For", "203.0.113.60").send({ email, password: "correct-horse-battery", name: "Verifier" });
    expect(res.status).toBe(200);
    await vi.waitFor(() => expect(mails.some((m) => m.to === email && /Verification link/.test(m.devNote ?? ""))).toBe(true));
    const link = mails.filter((m) => m.to === email && /Verification link/.test(m.devNote ?? "")).at(-1).devNote.replace("Verification link: ", "");
    return { email, link, path: `${new URL(link).pathname}${new URL(link).search}` };
  };

  it("points at the API's public address and returns the person to the web app", async () => {
    const { link, path } = await verifyPath();
    expect(link.startsWith("https://api.kayacampus.example/api/auth/verify-email?token=")).toBe(true);
    const res = await request(app).get(path);
    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(/^https:\/\/app\.kayacampus\.example\/verify-email/);
    expect(res.headers.location).not.toContain("error=");
  });

  it("refuses to redirect to a site that is not a trusted origin", async () => {
    const { path } = await verifyPath();
    const hostile = path.replace(/callbackURL=[^&]*/, `callbackURL=${encodeURIComponent("https://evil.example/phish")}`);
    const res = await request(app).get(hostile);
    expect(res.headers.location ?? "").not.toContain("evil.example");
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
