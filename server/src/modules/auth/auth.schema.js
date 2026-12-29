import { z } from "zod";

// One password rule for everyone. better-auth enforces the same minimum, so the two never disagree.
export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

const email = z.string().trim().email("Enter a valid email address");
const newPassword = z.string().min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`).max(PASSWORD_MAX);

// Which sign-in page the person used. The server checks it against the kind of account.
export const PORTALS = ["student", "manager", "admin"];

export const registerManagerSchema = z.object({
  body: z.object({
    email,
    password: newPassword,
    user_type: z.literal("HOSTEL_MANAGER"),
    name: z.string().trim().optional(),
  }),
});

export const signUpSchema = z.object({
  body: z.object({
    email,
    password: newPassword,
    name: z.string().trim().optional(),
  }),
});

export const signInSchema = z.object({
  body: z.object({
    email,
    password: z.string().min(1).max(PASSWORD_MAX),
    portal: z.enum(PORTALS, { error: "portal must be student, manager or admin" }),
  }),
});
