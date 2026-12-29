// Student sign-up (school email only), email verification, and the rule that an unverified student
// cannot pay or book. Runs against the real better-auth with an in-memory database.
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const state = vi.hoisted(() => {
  process.env.TRUST_PROXY = "1";
  process.env.CLIENT_URL = "https://app.kayacampus.example";
  process.env.CORS_ORIGIN = "https://app.kayacampus.example";
  delete process.env.PAYSTACK_SECRET_KEY; // the payment route then answers 503 without calling Paystack
  return { schools: new Set(["st.school.edu.gh", "students.other.edu.tg"]), mails: [] };
});

vi.mock("../auth-convex-adapter.js", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const db = { user: [], session: [], account: [], verification: [] };
  return { convexAdapter: () => memoryAdapter(db), __db: db };
});
vi.mock("../src/config/convexClient.js", async () => {
  const { getFunctionName } = await import("convex/server");
  const answer = async (fn, args) => {
    switch (getFunctionName(fn)) {
      case "users:getSuspension":
        return { suspended: false };
      case "schools:findByEmailDomain":
        return state.schools.has(args.domain) ? { id: "school1", name: "A School" } : null;
      case "users:getProfileComplete":
        return { profile_complete: false };
      case "users:updateProfile":
        return { id: "manager1", email: "manager@gmail.com", name: "Manager" };
      default:
        return {};
    }
  };
  return { cq: vi.fn(answer), cm: vi.fn(answer), ca: vi.fn(answer) };
});
vi.mock("../src/utils/mailer.js", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    sendMail: vi.fn(async (mail) => {
      state.mails.push(mail);
      return { sent: false };
    }),
  };
});

const { default: app } = await import("../src/app.js");
const { __db } = await import("../auth-convex-adapter.js");
const { cm } = await import("../src/config/convexClient.js");

const PASSWORD = "correct-horse-battery";
let visitor = 0;
const nextVisitor = () => `192.0.2.${(visitor += 1) % 250}`;
let counter = 0;
const studentEmail = () => `student${(counter += 1)}@st.school.edu.gh`;

const signUp = (email, extra = {}) =>
  request(app).post("/api/auth/sign-up/email").set("X-Forwarded-For", nextVisitor()).send({ email, password: PASSWORD, name: "Ama Mensah", ...extra });
const signIn = (email, portal = "student") =>
  request(app).post("/api/auth/sign-in/email").set("X-Forwarded-For", nextVisitor()).send({ email, password: PASSWORD, portal });
const cookieOf = (res) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).join("; ");
const verificationMail = (to) => state.mails.filter((m) => m.to === to && /Verification link/.test(m.devNote ?? "")).at(-1);
const linkIn = (mail) => mail.devNote.replace("Verification link: ", "");
// the better-auth link points at the API host; the test talks to the app directly
const pathOf = (link) => {
  const url = new URL(link);
  return `${url.pathname}${url.search}`;
};

async function signedInStudent() {
  const email = studentEmail();
  expect((await signUp(email)).status).toBe(200);
  const res = await signIn(email);
  expect(res.status).toBe(200);
  return { email, cookie: cookieOf(res) };
}

beforeEach(() => {
  state.mails.length = 0;
});

describe("student sign-up: school email only", () => {
  it("accepts an email on an onboarded school's domain", async () => {
    const email = studentEmail();
    const res = await signUp(email);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
    expect(res.body.user.user_type).toBe("STUDENT");
  });

  it("accepts a school's domain in any letter case, and another country's school", async () => {
    expect((await signUp("Kofi.Boateng@ST.School.EDU.GH")).status).toBe(200);
    expect((await signUp("ama@students.other.edu.tg")).status).toBe(200);
  });

  it("refuses a personal email, with a clear reason and no account", async () => {
    const before = __db.user.length;
    const res = await signUp("someone@gmail.com");
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ success: false, code: "SCHOOL_NOT_ONBOARDED" });
    expect(res.body.message).toMatch(/school isn't on KayaCampus yet/i);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(__db.user.length).toBe(before);
  });

  it("refuses a school that is not onboarded, and lookalike or parent domains", async () => {
    for (const email of ["x@other.edu.gh", "x@school.edu.gh", "x@evil.st.school.edu.gh", "x@st.school.edu.gh.evil.com"]) {
      const res = await signUp(email);
      expect(res.status, email).toBe(403);
      expect(res.body.code).toBe("SCHOOL_NOT_ONBOARDED");
    }
  });

  it("checks the password rule before anything else", async () => {
    const res = await signUp(studentEmail(), { password: "short" });
    expect(res.status).toBe(400);
  });

  it("does not restrict manager sign-up", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .set("X-Forwarded-For", nextVisitor())
      .send({ email: "manager@gmail.com", password: PASSWORD, user_type: "HOSTEL_MANAGER", name: "Manager" });
    expect(res.status).toBe(201);
    // managers are not sent a verification email
    expect(verificationMail("manager@gmail.com")).toBeUndefined();
  });

  it("does not let the raw better-auth sign-up path around the rule", async () => {
    // /api/auth/sign-up/email is served by the controller above, so the rule applies to it
    const res = await request(app).post("/api/auth/sign-up/email").set("X-Forwarded-For", nextVisitor()).send({ email: "sneaky@gmail.com", password: PASSWORD, name: "Sneaky" });
    expect(res.status).toBe(403);
  });
});

describe("email verification", () => {
  it("sends a verification email at sign-up, pointing back into the web app", async () => {
    const email = studentEmail();
    await signUp(email);
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
    const mail = verificationMail(email);
    expect(mail.subject).toMatch(/verify your email/i);
    expect(mail.text).toContain("Verify my email");
    const link = linkIn(mail);
    expect(link).toContain("/api/auth/verify-email?token=");
    expect(decodeURIComponent(link)).toContain("callbackURL=https://app.kayacampus.example/verify-email");
  });

  it("verifies the account when the link is opened, then sends the person to the web app", async () => {
    const email = studentEmail();
    await signUp(email);
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
    expect(__db.user.find((u) => u.email === email).emailVerified).toBeFalsy();

    const res = await request(app).get(pathOf(linkIn(verificationMail(email))));
    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(/^https:\/\/app\.kayacampus\.example\/verify-email/);
    expect(res.headers.location).not.toContain("error=");
    expect(__db.user.find((u) => u.email === email).emailVerified).toBe(true);
  });

  it("using the link a second time is harmless", async () => {
    const email = studentEmail();
    await signUp(email);
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
    const path = pathOf(linkIn(verificationMail(email)));
    await request(app).get(path);
    const again = await request(app).get(path);
    expect(again.status).toBe(302);
    expect(again.headers.location).not.toContain("error=");
  });

  it("rejects a tampered link and sends the person back with an error, verifying nobody", async () => {
    const email = studentEmail();
    await signUp(email);
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
    const path = pathOf(linkIn(verificationMail(email))).replace(/token=([^&]+)/, (m, t) => `token=${t.slice(0, -4)}AAAA`);
    const res = await request(app).get(path);
    expect(res.headers.location ?? "").toMatch(/error=/);
    expect(__db.user.find((u) => u.email === email).emailVerified).toBeFalsy();
  });

  // The check that the link cannot redirect to an untrusted site is in production.config.test.js:
  // better-auth switches callback-URL validation off when it detects a test environment.

  it("closes better-auth's public send-verification-email path", async () => {
    const email = studentEmail();
    await signUp(email);
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
    await new Promise((resolve) => setTimeout(resolve, 100)); // let the welcome email settle too
    state.mails.length = 0;
    const res = await request(app).post("/api/auth/send-verification-email").set("X-Forwarded-For", nextVisitor()).send({ email });
    expect(res.status).toBe(404);
    expect(state.mails).toHaveLength(0);
  });
});

describe("resend verification", () => {
  it("needs a signed-in person", async () => {
    const res = await request(app).post("/api/auth/resend-verification").send({});
    expect(res.status).toBe(401);
  });

  it("sends a fresh link to the signed-in student", async () => {
    const { email, cookie } = await signedInStudent();
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
    state.mails.length = 0;
    const res = await request(app).post("/api/auth/resend-verification").set("Cookie", cookie).send({});
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ sent: true });
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
  });

  it("says so, and sends nothing, when already verified", async () => {
    const { email, cookie } = await signedInStudent();
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
    await request(app).get(pathOf(linkIn(verificationMail(email))));
    state.mails.length = 0;
    const res = await request(app).post("/api/auth/resend-verification").set("Cookie", cookie).send({});
    expect(res.body.data).toEqual({ alreadyVerified: true });
    expect(state.mails).toHaveLength(0);
  });

  it("is limited to five a hour for each person", async () => {
    const { cookie } = await signedInStudent();
    const statuses = [];
    for (let i = 0; i < 7; i += 1) statuses.push((await request(app).post("/api/auth/resend-verification").set("Cookie", cookie).send({})).status);
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});

describe("an unverified student cannot pay or book", () => {
  it("is refused with EMAIL_NOT_VERIFIED when starting a payment", async () => {
    const { cookie } = await signedInStudent();
    const res = await request(app).post("/api/payments/initialize").set("Cookie", cookie).send({ amount: 100 });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("is refused with EMAIL_NOT_VERIFIED when creating a booking", async () => {
    const { cookie } = await signedInStudent();
    const res = await request(app).post("/api/bookings").set("Cookie", cookie).send({});
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("gets past the gate once verified", async () => {
    const { email, cookie } = await signedInStudent();
    await vi.waitFor(() => expect(verificationMail(email)).toBeTruthy());
    await request(app).get(pathOf(linkIn(verificationMail(email))));

    const payment = await request(app).post("/api/payments/initialize").set("Cookie", cookie).send({ amount: 100 });
    expect(payment.body.code).not.toBe("EMAIL_NOT_VERIFIED");
    expect(payment.status).toBe(503); // not configured in this test: the gate itself let the request through

    const booking = await request(app).post("/api/bookings").set("Cookie", cookie).send({});
    expect(booking.body.code).not.toBe("EMAIL_NOT_VERIFIED");
  });

  it("cannot be skipped by marking oneself verified through the profile update", async () => {
    const { cookie } = await signedInStudent();
    cm.mockClear();
    const res = await request(app).patch("/api/users/me").set("Cookie", cookie).send({ emailVerified: true, name: "Ama" });
    expect(res.status).not.toBe(403);
    const patches = cm.mock.calls.map(([, args]) => args?.patch).filter(Boolean);
    expect(patches.length).toBeGreaterThan(0);
    for (const patch of patches) expect(patch).not.toHaveProperty("emailVerified");
    // and the gate still holds
    const pay = await request(app).post("/api/payments/initialize").set("Cookie", cookie).send({ amount: 100 });
    expect(pay.body.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("does not apply to managers", async () => {
    const email = "manager2@gmail.com";
    await request(app).post("/api/auth/register").set("X-Forwarded-For", nextVisitor()).send({ email, password: PASSWORD, user_type: "HOSTEL_MANAGER", name: "Manager" });
    __db.user.find((u) => u.email === email).user_type = "HOSTEL_MANAGER";
    const signedIn = await signIn(email, "manager");
    expect(signedIn.status).toBe(200);
    const res = await request(app).post("/api/payments/initialize").set("Cookie", cookieOf(signedIn)).send({ amount: 100 });
    expect(res.body.code).not.toBe("EMAIL_NOT_VERIFIED");
  });
});
