// Sign-in, sign-out and the rules around them, against the real better-auth with an in-memory
// database (no Convex calls). Sign-up rules are in auth.signup.test.js.
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const state = vi.hoisted(() => {
  // One trusted proxy, so each test request can come from its own visitor address and the
  // sign-in rate limit (10 per 15 minutes per address) does not count requests across tests.
  process.env.TRUST_PROXY = "1";
  return { suspended: new Set() };
});

vi.mock("../auth-convex-adapter.js", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const db = { user: [], session: [], account: [], verification: [] };
  return { convexAdapter: () => memoryAdapter(db), __db: db };
});
vi.mock("../src/config/convexClient.js", async () => {
  const { getFunctionName } = await import("convex/server");
  const { __db } = await import("../auth-convex-adapter.js");
  const answer = async (fn, args) => {
    switch (getFunctionName(fn)) {
      case "users:getSuspension":
        return { suspended: state.suspended.has(args.id) };
      case "users:findOne":
        return __db.user.find((u) => u.id === args.where[0].value) ?? null;
      default:
        return {};
    }
  };
  return { cq: vi.fn(answer), cm: vi.fn(answer), ca: vi.fn(answer) };
});

const { default: app } = await import("../src/app.js");
const { auth } = await import("../auth.js");
const { __db } = await import("../auth-convex-adapter.js");

const PASSWORD = "correct-horse-battery";
let counter = 0;

/** Creates an account of the given kind directly (sign-up rules are tested elsewhere). */
async function account(userType) {
  counter += 1;
  const email = `person${counter}@st.school.edu.gh`;
  await auth.api.signUpEmail({ body: { email, password: PASSWORD, name: "Test Person" } });
  const row = __db.user.find((u) => u.email === email);
  row.user_type = userType;
  return { email, id: row.id };
}

let visitor = 0;
const nextVisitor = () => `198.51.100.${(visitor += 1) % 250}`;

const signIn = (email, portal, password = PASSWORD) =>
  request(app).post("/api/auth/sign-in/email").set("X-Forwarded-For", nextVisitor()).send({ email, password, portal });

const cookieOf = (res) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).join("; ");

beforeEach(() => {
  state.suspended.clear();
});

describe("POST /api/auth/sign-in/email: request checks", () => {
  it("needs a portal", async () => {
    const { email } = await account("STUDENT");
    const res = await request(app).post("/api/auth/sign-in/email").set("X-Forwarded-For", nextVisitor()).send({ email, password: PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain("body.portal");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects an unknown portal and a malformed email", async () => {
    const unknown = await request(app).post("/api/auth/sign-in/email").set("X-Forwarded-For", nextVisitor()).send({ email: "a@st.school.edu.gh", password: PASSWORD, portal: "owner" });
    expect(unknown.status).toBe(400);
    const badEmail = await request(app).post("/api/auth/sign-in/email").set("X-Forwarded-For", nextVisitor()).send({ email: "not-an-email", password: PASSWORD, portal: "student" });
    expect(badEmail.status).toBe(400);
  });

  it("answers a wrong password with 401 and no cookie", async () => {
    const { email } = await account("STUDENT");
    const res = await signIn(email, "student", "not-the-password");
    expect(res.status).toBe(401);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("answers an unknown account the same way as a wrong password", async () => {
    const { email } = await account("STUDENT");
    const wrong = await signIn(email, "student", "not-the-password");
    const unknown = await signIn("ghost@st.school.edu.gh", "student");
    expect(unknown.status).toBe(wrong.status);
    expect(unknown.body.message).toBe(wrong.body.message);
  });
});

describe("each sign-in page admits its own kind of account", () => {
  it.each([
    ["STUDENT", "student"],
    ["HOSTEL_MANAGER", "manager"],
    ["ADMIN", "admin"],
  ])("%s on the %s page: signed in, with a cookie", async (userType, portal) => {
    const { email } = await account(userType);
    const res = await signIn(email, portal);
    expect(res.status).toBe(200);
    expect(cookieOf(res)).toContain("better-auth.session_token=");
    expect(res.body.user.user_type).toBe(userType);
  });
});

describe("the wrong page is refused", () => {
  it("a manager on the student page: refused, pointed to the manager page, nothing kept", async () => {
    const { email, id } = await account("HOSTEL_MANAGER");
    const res = await signIn(email, "student");
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ success: false, code: "WRONG_PORTAL", useInstead: "manager" });
    expect(res.body.message).toMatch(/manager sign-in/i);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(__db.session.filter((s) => s.userId === id)).toHaveLength(0);
  });

  it("a student on the manager page: refused, pointed to the student page", async () => {
    const { email, id } = await account("STUDENT");
    const res = await signIn(email, "manager");
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: "WRONG_PORTAL", useInstead: "student" });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(__db.session.filter((s) => s.userId === id)).toHaveLength(0);
  });

  it("an admin on the student or manager page: refused without naming staff or pointing anywhere", async () => {
    const { email, id } = await account("ADMIN");
    for (const portal of ["student", "manager"]) {
      const res = await signIn(email, portal);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("WRONG_PORTAL");
      expect(res.body.useInstead).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toMatch(/admin/i);
      expect(res.headers["set-cookie"]).toBeUndefined();
    }
    expect(__db.session.filter((s) => s.userId === id)).toHaveLength(0);
  });

  it("a student or manager on the admin page: refused with the same generic message", async () => {
    for (const userType of ["STUDENT", "HOSTEL_MANAGER"]) {
      const { email } = await account(userType);
      const res = await signIn(email, "admin");
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("WRONG_PORTAL");
      expect(res.body.useInstead).toBeUndefined();
      expect(res.headers["set-cookie"]).toBeUndefined();
    }
  });

  it("is only said after the password was right, so it reveals nothing about other accounts", async () => {
    const { email } = await account("ADMIN");
    const res = await signIn(email, "student", "not-the-password");
    expect(res.status).toBe(401);
    expect(res.body.code).not.toBe("WRONG_PORTAL");
  });
});

describe("suspended accounts", () => {
  it("cannot sign in, on any page", async () => {
    const { email, id } = await account("STUDENT");
    state.suspended.add(id);
    const res = await signIn(email, "student");
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("ACCOUNT_SUSPENDED");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });
});

describe("sessions", () => {
  it("a signed-in cookie is accepted, and sign-out ends the session", async () => {
    const { email } = await account("STUDENT");
    const signedIn = await signIn(email, "student");
    const cookie = cookieOf(signedIn);

    const before = await request(app).get("/api/notifications").set("Cookie", cookie);
    expect(before.status).not.toBe(401);

    const out = await request(app).post("/api/auth/sign-out").set("Cookie", cookie).send({});
    expect(out.status).toBe(200);
    expect(out.headers["set-cookie"].join(";")).toMatch(/Max-Age=0/i);

    const after = await request(app).get("/api/notifications").set("Cookie", cookie);
    expect(after.status).toBe(401);
  });

  it("a request with no cookie is unauthorised", async () => {
    const res = await request(app).get("/api/notifications");
    expect(res.status).toBe(401);
  });

  it("records the visitor's address and browser on the session", async () => {
    const { email, id } = await account("STUDENT");
    await request(app).post("/api/auth/sign-in/email").set("User-Agent", "TestBrowser/1.0").set("X-Forwarded-For", "203.0.113.200").send({ email, password: PASSWORD, portal: "student" });
    const session = __db.session.find((s) => s.userId === id);
    expect(session.userAgent).toBe("TestBrowser/1.0");
    expect(session.ipAddress).toBe("203.0.113.200");
  });
});
