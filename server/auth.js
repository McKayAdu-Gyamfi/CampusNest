import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { convexAdapter } from "./auth-convex-adapter.js";
import { cq } from "./src/config/convexClient.js";
import { api } from "./convex/_generated/api.js";
import { passwordResetEmail, sendMail } from "./src/utils/mailer.js";
import { verifyEmailEmail } from "./src/emails/templates.js";
import { canResetByEmail } from "./src/utils/passwordReset.js";
import { logger } from "./src/config/logger.js";
import { parseOrigins } from "./src/config/env.js";

const isProduction = process.env.NODE_ENV === "production";
// Set when the web app and the API are on subdomains of one domain (app.example.com, api.example.com):
// the session cookie is then shared between them. Leave unset when the browser only talks to one address.
const cookieDomain = (process.env.COOKIE_DOMAIN || "").trim().replace(/^\./, "") || undefined;

export const auth = betterAuth({

  // ── Tell BetterAuth to use Convex instead of Postgres ────
  database: convexAdapter(),

  // ── Origins allowed to complete auth flows / receive session cookies ──
  // better-auth recommends setting this explicitly rather than relying only
  // on the app-level CORS allowlist in app.js.
  trustedOrigins: parseOrigins(process.env.CORS_ORIGIN),

  // ── Sessions and the cookie that carries them ───────────────
  // A session lasts 7 days and is renewed (its expiry pushed out) at most once a day while it is in use.
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  advanced: {
    // Production: always Secure (and the __Secure- cookie name prefix), even behind a proxy that
    // terminates https. Development over http://localhost keeps plain cookies.
    useSecureCookies: isProduction,
    // HttpOnly: page scripts cannot read the cookie. Lax: sent on same-site requests and top-level
    // navigations, never on requests from other sites.
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    ...(cookieDomain && { crossSubDomainCookies: { enabled: true, domain: cookieDomain } }),
  },

  // ── Email/Password Authentication ─────────────
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 60 * 60, // the emailed link works for one hour, once
    // A reset signs the account out everywhere: whoever held the old password loses access.
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      if (!canResetByEmail(user)) {
        logger.warn("password reset requested for an account that cannot reset by email; no email sent");
        return;
      }
      // Deliberately not awaited, so sending (SMTP can take seconds) doesn't add to
      // the response time. The request route also holds every answer to a fixed
      // minimum time (minResponseTime) so timing can't reveal which emails exist.
      const { subject, text, html } = passwordResetEmail({ name: user.name, url });
      sendMail({ to: user.email, subject, text, html, devNote: `Reset link: ${url}` })
        .catch((err) => logger.error({ err }, "could not send the password reset email"));
    },
  },

  // ── Email verification ──────────────────────
  // Students must verify before they can pay or book (see requireVerifiedEmail). The first email is sent by
  // the sign-up route, and the app's "resend" button asks for another; better-auth's own public
  // /send-verification-email path is closed (auth.routes.js) so it can't be used to mail other people.
  // The link is a signed token valid for 24 hours; opening it again after verifying is harmless.
  emailVerification: {
    sendOnSignUp: false,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      if (!user?.email || user.suspended_at) return;
      const { subject, text, html } = verifyEmailEmail({ name: user.name, email: user.email, url });
      // Not awaited: a slow mail server must not slow the response.
      sendMail({ to: user.email, subject, text, html, devNote: `Verification link: ${url}` })
        .catch((err) => logger.error({ err }, "could not send the verification email"));
    },
  },

  // ── Expose Custom Fields in Response ────────
  user: {
    additionalFields: {
      // input: false blocks these from better-auth's own generic
      // /api/auth/update-user endpoint — without it, any signed-in user
      // could POST {"user_type":"ADMIN"} there and grant themselves admin,
      // or flip profile_complete to bypass requireCompleteProfile. Only
      // databaseHooks (on create) and this app's own server-side logic
      // (registerManager, the profile-completion endpoints) may set these.
      user_type: {
        type: "string",
        input: false,
      },
      profile_complete: {
        type: "boolean",
        input: false,
      },
      payment_details: {
        type: "string",
      },
      // Set by an admin (see users.setSuspended). Never writable by the user.
      suspended_at: {
        type: "number",
        required: false,
        input: false,
      }
    }
  },

  // ── Assign Default Role On Signup ─────
  // Every generic sign-up (the public /sign-up/email path) starts as an
  // unverified STUDENT regardless of email domain. HOSTEL_MANAGER is never
  // auto-granted here: it is only ever set by the dedicated, explicit
  // /api/auth/register (registerManager) flow, which issues its own
  // follow-up UPDATE after this hook runs. Previously any signup with an
  // email outside ALLOWED_EMAIL_DOMAIN was auto-assigned HOSTEL_MANAGER,
  // letting anyone self-escalate to a privileged role with zero
  // verification — that fallback has been removed.
  databaseHooks: {
    // A suspended account can't open a new session, so it can't sign in. (Open
    // sessions are deleted at suspension time and requireAuth re-checks every request.)
    session: {
      create: {
        before: async (session) => {
          const s = await cq(api.users.getSuspension, { id: session.userId });
          if (s?.suspended) {
            throw new APIError("FORBIDDEN", {
              message: "This account has been suspended. Please contact support.",
              code: "ACCOUNT_SUSPENDED",
            });
          }
          return { data: session };
        },
      },
    },
    user: {
      create: {
        before: (user) => {
          user.user_type = "STUDENT";
          // The student will need to call /api/users/me/profile-complete to update their details
          user.profile_complete = false;
          return { data: user };
        }
      }
    }
  }
});
