import rateLimit from "express-rate-limit";

// The visitor's address comes from Express (req.ip), which only believes X-Forwarded-For for the
// number of proxies set in TRUST_PROXY. The library's own warning about that header is therefore
// switched off: the setting is checked at start-up instead.
const base = {
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
};

// Sign-in is the classic brute-force/credential-stuffing target — keep this tight.
export const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,
  ...base,
  message: { success: false, message: "Too many sign-in attempts. Please try again later." },
});

// Password-reset requests send an email, so cap them per IP to stop the
// endpoint being used to spam inboxes or burn the mail quota.
export const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 5,
  ...base,
  message: { success: false, message: "Too many reset requests. Please try again in an hour." },
});

// Choosing the new password is a separate, looser budget: a normal reset is one
// email request followed by a few attempts (typos, rules not met), and the
// single-use token is what actually protects this step.
export const passwordResetConfirmLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 20,
  ...base,
  message: { success: false, message: "Too many attempts. Please try again later." },
});

// Registration/sign-up is lower-frequency by nature; a looser window still
// stops automated account-creation spam without bothering real users.
export const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 5,
  ...base,
  message: { success: false, message: "Too many accounts created from this address. Please try again later." },
});

// Asking for another verification email: per signed-in person (not per address, because many students
// share one campus network), so the endpoint cannot be used to flood one inbox.
export const resendVerificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 5,
  ...base,
  keyGenerator: (req) => req.user?.id ?? "anonymous",
  message: { success: false, message: "Too many verification emails requested. Please try again in an hour." },
});
