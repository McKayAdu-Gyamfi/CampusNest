// Same production-like setup as production.config.test.js but with no COOKIE_DOMAIN: the layout where
// the browser talks to one address only (the web host forwards /api to the API). The cookie then
// belongs to that one host and carries no Domain attribute.
import { describe, it, expect, vi, afterAll } from "vitest";
import request from "supertest";

const ORIGIN = "https://myapp.vercel.example";

const saved = vi.hoisted(() => {
  const previous = { ...process.env };
  process.env.NODE_ENV = "production";
  // vitest sets TEST=true, which makes better-auth believe it is in a test run and relax its own
  // checks (callback URL validation among them). These tests are meant to behave like production.
  delete process.env.TEST;
  process.env.BETTER_AUTH_URL = "https://myapp.vercel.example";
  process.env.BETTER_AUTH_SECRET = "Prod-like-secret-for-tests-0123456789abcdef";
  process.env.CORS_ORIGIN = "https://myapp.vercel.example";
  delete process.env.COOKIE_DOMAIN;
  process.env.TRUST_PROXY = "2";
  return previous;
});

vi.mock("../auth-convex-adapter.js", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return { convexAdapter: () => memoryAdapter({ user: [], session: [], account: [], verification: [] }) };
});
vi.mock("../src/config/convexClient.js", () => ({
  cq: vi.fn(async () => ({ suspended: false })),
  cm: vi.fn(async () => ({})),
  ca: vi.fn(async () => ({})),
}));

const { default: app } = await import("../src/app.js");
const { auth } = await import("../auth.js");

afterAll(() => {
  process.env = saved;
});

describe("session cookie without a shared domain", () => {
  it("is Secure, HttpOnly and SameSite=Lax, with no Domain attribute", async () => {
    await auth.api.signUpEmail({ body: { email: "solo@st.school.edu.gh", password: "correct-horse-battery", name: "Solo" } });
    const res = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", ORIGIN)
      .send({ email: "solo@st.school.edu.gh", password: "correct-horse-battery", portal: "student" });
    expect(res.status).toBe(200);
    const cookie = res.headers["set-cookie"].find((c) => c.includes("session_token"));
    expect(cookie).toMatch(/^__Secure-better-auth\.session_token=/);
    expect(cookie).toMatch(/;\s*Secure/i);
    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*SameSite=Lax/i);
    expect(cookie).not.toMatch(/Domain=/i);
  });

  it("uses the app built from the environment: two trusted proxies", async () => {
    // TRUST_PROXY=2 is read from the environment by the default app: the address two entries from the right is the visitor's
    const attempt = (forwarded) =>
      request(app).post("/api/auth/sign-in/email").set("Origin", ORIGIN).set("X-Forwarded-For", forwarded).send({ email: "nobody@st.school.edu.gh", password: "wrong-password-1", portal: "student" });
    const statuses = [];
    for (let i = 0; i < 12; i += 1) statuses.push((await attempt(`1.1.1.${i}, 203.0.113.21, 10.9.9.9`)).status);
    expect(statuses[10]).toBe(429);
    const otherVisitor = await attempt("1.1.1.1, 203.0.113.22, 10.9.9.9");
    expect(otherVisitor.status).not.toBe(429);
  });
});
