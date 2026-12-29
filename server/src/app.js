import express from "express";
import cors from "cors";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";

import { auth } from "../auth.js";
import hostelsRouter from "./modules/hostels/hostels.routes.js";
import roomsRouter from "./modules/rooms/rooms.routes.js";
import bookingsRouter from "./modules/bookings/bookings.routes.js";
import complaintsRouter from "./modules/complaints/complaints.routes.js";
import reviewsRouter from "./modules/reviews/reviews.routes.js";
import usersRouter from "./modules/users/users.routes.js";
import authRouter from "./modules/auth/auth.routes.js";
import settingsRouter from "./modules/settings/settings.routes.js";
import schoolsRouter from "./modules/schools/schools.routes.js";
import paymentsRouter from "./modules/payments/payments.routes.js";
import notificationsRouter from "./modules/notifications/notifications.routes.js";
import auditRouter from "./modules/audit/audit.routes.js";
import statsRouter from "./modules/stats/stats.routes.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { httpLogger } from "./config/logger.js";
import { parseOrigins, parseTrustProxy } from "./config/env.js";
import { trustedClientAddress, requireTrustedOrigin } from "./middlewares/security.middleware.js";

/**
 * Builds the Express app. Options exist so tests can build the app with production-like settings;
 * the server itself uses the defaults, which read the environment.
 *
 * @param {{ trustProxy?: number, origins?: string[] }} [options]
 */
export function createApp(options = {}) {
  const trustProxy = options.trustProxy ?? parseTrustProxy(process.env.TRUST_PROXY) ?? 0;
  const origins = options.origins ?? parseOrigins(process.env.CORS_ORIGIN);

  const app = express();

  // How many reverse proxies stand between the internet and this server (0: none). It decides which
  // address is treated as the visitor's, so rate limits are per person and cannot be forged.
  app.set("trust proxy", trustProxy);

  // First, so every request (including refused ones) gets an id and one access-log line.
  app.use(httpLogger);
  app.use(helmet());
  app.use(cors({
    origin: origins,
    credentials: true,
    maxAge: 600,
    exposedHeaders: ["X-Request-Id"],
  }));
  app.use(trustedClientAddress);
  app.use(requireTrustedOrigin(origins));

  // Custom Auth Routes (must be before Better Auth wildcard)
  app.use("/api/auth", authRouter);

  // Better Auth Route Handler
  app.all(/\/api\/auth.*/, toNodeHandler(auth));

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Application Routes
  app.use("/api/hostels", hostelsRouter);
  app.use("/api/rooms", roomsRouter);
  app.use("/api/bookings", bookingsRouter);
  app.use("/api/complaints", complaintsRouter);
  app.use("/api/reviews", reviewsRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/schools", schoolsRouter);
  app.use("/api/stats", statsRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/audit", auditRouter);

  // Error Handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
