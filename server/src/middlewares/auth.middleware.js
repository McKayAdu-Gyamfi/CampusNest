import { auth } from "../../auth.js";
import { cq } from "../config/convexClient.js";
import { api } from "../../convex/_generated/api.js";
import { logFor } from "../config/logger.js";

export const requireAuth = async (req, res, next) => {
  try {
    const session = await auth.api.getSession({
      headers: req.headers,
    });

    if (!session || !session.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    // Belt and braces: suspension also deletes the sessions, but a request
    // already in flight (or a cached session) must not slip through.
    if (session.user.suspended_at) {
      return res.status(403).json({ success: false, code: "ACCOUNT_SUSPENDED", message: "This account has been suspended. Please contact support." });
    }

    req.user = session.user;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireRole = (role) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    // Strict matching per requirements:
    if (req.user.user_type !== role) {
      logFor(req).warn({ userId: req.user.id, userType: req.user.user_type, requiredRole: role }, "role check refused a request");
      return res.status(403).json({ success: false, message: "Forbidden: insufficient permissions" });
    }
    next();
  };
};

export const requireCompleteProfile = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const user = await cq(api.users.getProfileComplete, { id: req.user.id });

    if (!user) {
      logFor(req).warn({ userId: req.user.id }, "signed-in user has no row in the database");
      return res.status(401).json({ success: false, message: "User not found" });
    }

    if (!user.profile_complete && req.user.user_type === "STUDENT") {
      return res.status(403).json({ success: false, code: "PROFILE_INCOMPLETE", message: "Please complete your profile before making a booking." });
    }

    next();
  } catch (err) {
    next(err);
  }
};

/**
 * Students must have confirmed their email address before they can pay or book.
 * (Managers and admins are not asked to.) Use after requireAuth.
 */
export const requireVerifiedEmail = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  if (req.user.user_type === "STUDENT" && !req.user.emailVerified) {
    return res.status(403).json({
      success: false,
      code: "EMAIL_NOT_VERIFIED",
      message: "Please verify your email address first. We sent a link to your inbox, and you can ask for a new one in the app.",
    });
  }
  next();
};
