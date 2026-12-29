import { auth } from "../../../auth.js";
import { cm } from "../../config/convexClient.js";
import { api } from "../../../convex/_generated/api.js";
import { emailWelcome } from "../../emails/events.js";
import { logFor } from "../../config/logger.js";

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
// POST /api/auth/sign-up/email
export const signUp = async (req, res, next) => {
  try {
    const { email, password, name } = req.body;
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
      void emailWelcome({ name: data?.user?.name || name || email.split("@")[0], email: data?.user?.email || email }, "student");
    }

    res.status(response.status).json(data);
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/sign-in/email
export const signIn = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const response = await auth.api.signInEmail({
      body: { email, password },
      headers: req.headers,
      asResponse: true
    });

    response.headers.forEach((value, key) => {
      res.append(key, value);
    });

    const data = await response.json().catch(() => ({}));
    if (response.status >= 400) logFor(req).warn({ status: response.status, code: data?.code }, "sign-in refused");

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
