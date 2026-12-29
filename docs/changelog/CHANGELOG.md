# Changelog

All notable changes to KayaCampus are recorded here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Each module of work adds an entry
when it is finished and the full-app regression has been run (see `docs/WORKFLOW.md`).

## [Unreleased]

Work on branch `convex-tour-storage`: 156 commits ahead of `main`, from 2026-07-20 to 2026-11-10.
Nothing has been released to production yet. For the plans and the analysis of each module, see `docs/plans/` and `docs/reports/`.

### Module M2: auth and platform hardening (2026-12-29, branch `feat/auth-platform`)

Added
- Students register only with an email on an onboarded school's domain (admin Schools page). Managers are not restricted.
- Email verification: a link is emailed at sign-up (valid 24 hours, resend available), a "check your email" step ends onboarding, and students see a notice on Home and at the payment step. Students cannot pay or book until verified.
- Server-enforced sign-in pages: the student, manager and admin pages each admit only their own kind of account.
- One structured logger (pino) with a request id on every response (`X-Request-Id`), one access line per request, and logs that cannot carry cookies, tokens, emails or the server's secrets.
- Start-up settings check: production refuses to start with a missing or weak setting (secrets under 32 characters, http addresses, wildcard or local CORS origins, unset `TRUST_PROXY`, ...).
- `TRUST_PROXY` (number of trusted reverse proxies) and `COOKIE_DOMAIN` (shared cookie for `app.` and `api.` subdomains) settings; `client/.env.example`.
- Production-like tests for cookies, CORS, the origin guard and per-visitor rate limits; a post-deployment verification list (`docs/post-deployment-verification.md`).

Fixed
- The home page greeted every student as "Sarah"; it now uses the signed-in student's own first name (and just "Welcome back" when there is no name).

Changed
- Session cookie settings and session length (7 days, renewed daily) are explicit: HttpOnly, `SameSite=Lax`, Secure with the `__Secure-` prefix in production.
- One password minimum (8 characters) for students, managers and admins (manager sign-up and admin creation checked 6).
- Sign-in and sign-up pass the request to better-auth, so sessions record the visitor's address and browser.
- Demo seed accounts are marked email-verified.
- Dependencies: `better-auth` 1.5.5 to 1.7.32, `proxy-addr` 2.0.7 to 2.0.8 (server and client), `cross-spawn` 7.0.6 to 7.1.2 and `vite` 8.0.1 to 8.4.6 (client). The server's production audit falls from 3 critical findings to none (14 before this module started, 2 critical) and the client's from 2 to none. `server/.npmrc` (`legacy-peer-deps=true`) keeps `vitest` and `vite` dev-only in the lockfile; `vite.config.ts` uses `import.meta.dirname`.
- The weak auth tests (which passed on 404 and 500) were replaced by real ones.

Security
- Rate limits and the stored session address use an address a visitor cannot forge: Express's `req.ip` for the trusted number of proxies is written back to `X-Forwarded-For`, which better-auth would otherwise have read from the visitor.
- State-changing requests (POST, PUT, PATCH, DELETE) from an `Origin` outside `CORS_ORIGIN` are refused, because a cookie shared across subdomains is also sent from sibling subdomains.
- better-auth's public `/send-verification-email` is closed; verification emails are sent only by this app.
- A refused sign-in page opens no session, sends no cookie, and names no staff accounts.

Removed
- Google and Microsoft sign-in buttons, `MICROSOFT_*` and `ALLOWED_EMAIL_DOMAIN` from `.env.example`.

Known issues: see `docs/reports/2026-12-29-auth-and-platform.md` (the new Convex function must be deployed to the development deployment; real-domain checks are on the post-deployment list).

### Added (earlier work on this branch)

**Students**
- A separate sign-in and sign-up page for each role: `/student/login`, `/manager/login`, `/admin/login`. The student page links discreetly to manager sign-in.
- Forgot and reset password for students and managers (single-use link, one hour, ends all sessions).
- Hostel pages at `/hostels/:id`, with Explore search and filters kept in the address bar so links and the Back button work.
- Profile fields, completion prompts and one account-settings page.
- Checkout with Paystack (mobile money and card) and booking pages.
- Notifications: floating cards, a bell menu and a notifications page with filters, counts and an overview.
- Enquiries to hostels, complaints, and one review per student after a stay.
- 360° room tours in the live preview, using the hostel's own tour when one exists.
- "New" label on hostels that have no reviews yet.

**Managers**
- Console on real data: properties, rooms, photos, bookings, clients, messages and profile.

**Admins**
- Hostel moderation: approve, reject (with a reason the manager sees) or take offline; manager contact details; photo upload and removal.
- Users: search and filters, details, suspend and reactivate (blocks sign-in and ends sessions), create admin.
- Schools: add, edit and delete.
- Bookings and payments (read-only), complaints inbox with replies, review removal, room-tour upload and preview.
- Audit log of admin actions, a "My account" page and a working notification bell.

**Platform**
- Email: welcome, payment receipt, new-booking request for managers, booking approved, declined or cancelled, enquiry reply, password reset. One shared branded layout; sent after the action succeeds and never blocks a request.
- In-app notifications with links to the relevant page.
- Convex backend with a custom better-auth adapter.
- Paystack payment verification and a duplicate-payment guard.
- Optional tiling service for 360° tours, falling back to a single image.
- Installable app (PWA): manifest, service worker and install prompt (contributed in pull request #7).
- Demo seed script with student, manager and admin accounts.
- Page titles, a 404 page, legacy URL redirects and one list of all routes (`client/src/lib/routes.ts`).

### Changed
- Data and authentication moved from Supabase and Postgres to Convex.
- The Student and Manager tabs on the sign-in page were replaced by a small "Manager sign in" link.
- Notifications page redesigned (it was a single narrow column).
- Hostel cards now open real `/hostels/:id` pages instead of an in-place overlay.

### Fixed
- Open tabs no longer land on an "Unauthorized" admin dashboard after the server ends the session: a 401 now signs the person out cleanly and the sign-in pages confirm a remembered session first.
- Password reset returned 500 (missing comparison operators in the verifications adapter); request and confirm now have separate rate limits; response time no longer reveals which emails exist.
- Random 500s from slow connections to Convex (Node's 250 ms connect timeout raised to 3 s).
- Room availability and hostel counters drifting out of sync; booking into a full room; releasing a bed on any exit from a confirmed booking.
- Ownership checks on bookings, complaints, reviews, rooms and uploads.
- Hostels with no reviews no longer show "0.0"; the demo seed no longer creates fake reviews.

### Security
- A shared secret is required on every Convex function that backs authentication.
- Rate limits on sign-in, sign-up, manager registration and password reset.
- Suspended accounts are refused at sign-in and on every request.
- Admin and suspended accounts are never sent reset links; reset redirects must stay on the app's own origin.
- Internal error details and stack traces are no longer returned to clients; secrets and database URLs are no longer logged.
- Uploaded file extensions come from the validated type, not the file name.
- Students can no longer grant themselves the manager role or set their own room.

### Removed
- Supabase and the Postgres code path, and the unused `bcryptjs` package.

### Known issues
Not yet done (planned modules): paid amount not checked against the room price, no payment webhook or refunds, remaining dependency updates, no CI, an oversized repository, and secrets handling and repository clean-up (module M0).
