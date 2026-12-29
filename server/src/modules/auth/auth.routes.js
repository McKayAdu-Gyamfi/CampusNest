import { Router } from "express";
import express from "express";
import * as controllers from "./auth.controller.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { registerManagerSchema, signInSchema, signUpSchema } from "./auth.schema.js";
import { minResponseTime, PASSWORD_RESET_MIN_MS } from "../../middlewares/minResponseTime.middleware.js";
import { signInLimiter, registrationLimiter, passwordResetLimiter, passwordResetConfirmLimiter, resendVerificationLimiter } from "../../middlewares/rateLimit.middleware.js";
import { requireAuth } from "../../middlewares/auth.middleware.js";

const router = Router();
const jsonParser = express.json();

// Custom route for MANAGER signup
router.post(
  "/register",
  registrationLimiter,
  jsonParser,
  validateRequest(registerManagerSchema),
  controllers.registerManager
);

// Standard explicit Auth endpoints mapped manually
router.post("/sign-up/email", registrationLimiter, jsonParser, validateRequest(signUpSchema), controllers.signUp);
router.post("/sign-in/email", signInLimiter, jsonParser, validateRequest(signInSchema), controllers.signIn);
router.post("/sign-out", jsonParser, controllers.signOut);

// Verification emails: a signed-in student asks for another one here. better-auth's own public
// /send-verification-email takes any address, so it is closed (the email is sent by this app instead).
router.post("/resend-verification", requireAuth, resendVerificationLimiter, controllers.resendVerification);
router.post("/send-verification-email", (req, res) => res.status(404).json({ success: false, message: "Not found" }));

// Better Auth serves these two; the limiter runs first, then the request falls
// through to its handler untouched (no body parser here, so the stream is intact).
router.post("/request-password-reset", passwordResetLimiter, minResponseTime(PASSWORD_RESET_MIN_MS));
router.post("/reset-password", passwordResetConfirmLimiter);

export default router;
