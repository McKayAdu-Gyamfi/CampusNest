import { auth } from "../../../auth.js";
import { cq, cm } from "../../config/convexClient.js";
import { api } from "../../../convex/_generated/api.js";
import { emailWelcome } from "../../emails/events.js";
import { logFor } from "../../config/logger.js";
import { appUrl } from "../../emails/layout.js";

// POST /api/auth/register
export const registerManager = async (req, res, next) => {
  try {
    const { email, password, user_type, name } = req.body;

    // 1. Call BetterAuth to create auth user
    const response = await auth.api.signUpEmail({
      body: {
        email,
        password,
        name: name || email.split("@")[0]
      }
    });
    if (response.error) {
      logFor(req).warn({ reason: response.error.message }, "manager sign-up refused");
      return res.status(400).json({ success: false, message: response.error.message });
    }

    const { user } = response;

    // 2. Immediately patch the new user's row in Convex to specify type
    // Since BetterAuth created the user row, we just mark them as HOSTEL_MANAGER
    const updatedUser = await cm(api.users.updateProfile, {
      id: user.id,
      patch: { user_type, profile_complete: false },
    });

    if (!updatedUser) {
      logFor(req).error({ userId: user.id }, "newly registered manager could not be updated");
      throw new Error("Newly registered manager could not be updated");
    }

    // Fire-and-forget: a slow or failing mail server must not affect sign-up.
    void emailWelcome({ name: updatedUser.name || name, email: updatedUser.email || email }, "manager");
    res.status(201).json({ success: true, data: updatedUser });
  } catch (err) {
    next(err);
  }
};
/** Where the emailed verification link sends the person afterwards (a page in the web app). */
const VERIFIED_PAGE = "/verify-email";

/** Asks better-auth to email a verification link. Never throws: failing to send must not fail the caller. */
async function startVerification(req, email) {
  try {
    await auth.api.sendVerificationEmail({ body: { email, callbackURL: appUrl(VERIFIED_PAGE) }, headers: req.headers });
  } catch (err) {
    logFor(req).error({ err }, "could not start email verification");
  }
}

const emailDomain = (email) => String(email).slice(String(email).lastIndexOf("@") + 1).toLowerCase();

// POST /api/auth/sign-up/email   (students)
// Only an address on an onboarded school's domain may register. Managers register through
// /api/auth/register and are not restricted. Existing accounts are not affected.
export const signUp = async (req, res, next) => {
  try {
    const { email, password, name } = req.body;

    const school = await cq(api.schools.findByEmailDomain, { domain: emailDomain(email) });
    if (!school) {
      logFor(req).info({ domain: emailDomain(email) }, "student sign-up refused: school not onboarded");
      return res.status(403).json({
        success: false,
        code: "SCHOOL_NOT_ONBOARDED",
        message: "Student accounts need your university email address, and your school isn't on KayaCampus yet.",
      });
    }

    const response = await auth.api.signUpEmail({
      body: { email, password, name: name || email.split("@")[0] },
      headers: req.headers,
      asResponse: true
    });

    // Pass cookies & headers from Better Auth response back to Express
    response.headers.forEach((value, key) => {
      res.append(key, value);
    });

    const data = await response.json().catch(() => ({}));
    if (response.status >= 400) logFor(req).warn({ status: response.status, code: data?.code }, "sign-up refused");
    else {
      // Fire-and-forget: a slow or failing mail server must not affect sign-up.
      void emailWelcome({ name: data?.user?.name || name || email.split("@")[0], email: data?.user?.email || email }, "student");
      void startVerification(req, data?.user?.email || email);
    }

    res.status(response.status).json(data);
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/resend-verification   (signed in)
export const resendVerification = async (req, res, next) => {
  try {
    if (req.user.emailVerified) return res.json({ success: true, data: { alreadyVerified: true } });
    await startVerification(req, req.user.email);
    res.json({ success: true, data: { sent: true } });
  } catch (err) {
    next(err);
  }
};

// Which kind of account each sign-in page is for.
const PORTAL_ACCOUNT_TYPE = { student: "STUDENT", manager: "HOSTEL_MANAGER", admin: "ADMIN" };

// What to tell someone who used the wrong page. Staff accounts are never named on the public pages.
function wrongPortalMessage(accountType, portal) {
  if (portal === "admin" || accountType === "ADMIN") return "These credentials can't be used on this page.";
  if (accountType === "HOSTEL_MANAGER") return "This is a hostel manager account. Please use the manager sign-in.";
  return "This is a student account. Please use the student sign-in.";
}

// POST /api/auth/sign-in/email   body { email, password, portal }
// `portal` is the sign-in page the person used. An account of another kind is refused: no session is
// kept, no cookie is sent, and the message says which page to use. This only happens after the
// password was right, so it tells nobody anything about accounts they cannot already sign in to.
export const signIn = async (req, res, next) => {
  try {
    const { email, password, portal } = req.body;
    const response = await auth.api.signInEmail({
      body: { email, password },
      headers: req.headers,
      asResponse: true
    });
    const data = await response.json().catch(() => ({}));

    if (response.status >= 400) {
      logFor(req).warn({ status: response.status, code: data?.code }, "sign-in refused");
      response.headers.forEach((value, key) => res.append(key, value));
      return res.status(response.status).json(data);
    }

    const accountType = data?.user?.user_type
      ?? (await cq(api.users.findOne, { where: [{ field: "id", value: data?.user?.id }] }))?.user_type;

    if (accountType !== PORTAL_ACCOUNT_TYPE[portal]) {
      // End the session that was just opened. Its cookie was never sent.
      if (data?.token) {
        await (await auth.$context).internalAdapter.deleteSession(data.token).catch(() => undefined);
      }
      logFor(req).warn({ portal, accountType, userId: data?.user?.id }, "sign-in refused: wrong portal");
      return res.status(403).json({
        success: false,
        code: "WRONG_PORTAL",
        message: wrongPortalMessage(accountType, portal),
        // lets the public sign-in pages offer a link to the right place; never set for staff or on the staff page
        useInstead: portal === "admin" ? undefined : accountType === "HOSTEL_MANAGER" ? "manager" : accountType === "STUDENT" ? "student" : undefined,
      });
    }

    response.headers.forEach((value, key) => res.append(key, value));
    res.status(response.status).json(data);
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/sign-out
export const signOut = async (req, res, next) => {
  try {
    const response = await auth.api.signOut({
      headers: req.headers,
      asResponse: true
    });

    response.headers.forEach((value, key) => {
      res.append(key, value);
    });

    const data = await response.json().catch(() => ({}));
    res.status(response.status).json(data);
  } catch (err) {
    next(err);
  }
};
