# Module brief: Auth and platform hardening (M2)

| | |
|---|---|
| Status | **Approved by the owner on 2026-12-29 ("I think you can go"). Building.** |
| Written | 2026-12-29 (revised the same day with the owner's decisions; final answers recorded in section 6) |
| Branch (once approved) | `feat/auth-platform`, from `convex-tour-storage` |
| Covers | P0-6, P1-8, S6, S7, S8, S10, S11 of the status report |

## 1. Goal

Make sign-in, sessions and the server's behaviour safe and predictable once the app is on the
internet, not only on `localhost`. Today everything has been exercised on one machine. In production
the web app and the API will sit on different addresses behind a hosting proxy, which changes how
cookies, rate limits and IP addresses behave. This module settles that, closes the open sign-in
decisions, and cleans up logging so the server can be run and watched safely.

## 2. What I found (how it works today)

- **Sessions are cookies.** better-auth sets the session cookie with `SameSite=Lax`. A `Lax` cookie is not sent on a request from one website to a different website. If the web app (for example on Vercel) and the API live on unrelated domains, **sign-in appears to work and then every request is "Unauthorized"**. This is the biggest risk in this module and cannot be seen on `localhost`.
- **No `trust proxy` setting.** Behind a host's proxy every visitor looks like the same address, so the sign-in limiter (10 per 15 minutes) and the sign-up limiter (5 per hour) would be shared by everyone. The opposite mistake (trusting the header blindly) lets anyone fake their address and skip the limits. better-auth has its own limiter that reads `X-Forwarded-For` by default, so the two limiters can disagree.
- **No start-up checks.** The server starts happily with missing or weak settings. In production it would run with whatever happens to be set.
- **Logging.** 56 `console` calls in 9 files. Sign-in and sign-up print the person's email; every authenticated request prints "Success for user". Nothing has a request id. The error handler prints the whole error object, and Convex argument errors can contain the arguments, which include the Convex adapter secret (to be confirmed by a test, see risks).
- **Sign-in portals are not enforced on the server.** A manager or admin who types their details on the student page is signed in and redirected, not refused. The admin page does refuse non-admins, but only in the browser: the server has already issued the session cookie, and the page then signs it out again. Anyone calling the API directly is never refused.
- **Email verification** exists as a field (`emailVerified`) but is never required or sent. Student sign-up accepts any email address; `ALLOWED_EMAIL_DOMAIN` is listed in `.env.example` but nothing reads it.
- **Google and Microsoft buttons** show a "coming soon" message. better-auth's OAuth has a known critical issue in the installed version (fixed by an upgrade, which belongs to the repo and security module).
- **Weak tests.** `server/tests/auth.test.js` accepts 404 and 500 as a pass, and calls routes that do not exist (`/sign-in`, `/sign-up`).
- Manager sign-up validates a 6-character password while the real rule is 8.

## 3. Requirements

Each is numbered so you can accept, change or drop them one by one.

**A. Proxy and client address**

1. A `TRUST_PROXY` setting (number of proxy hops, `0` for none). In production it must be set explicitly; no guessing.
2. The sign-in, sign-up, reset and better-auth limiters all use the **same** client address, derived from `TRUST_PROXY`, and a visitor cannot choose their own address by sending a header.

**B. Cookies and cross-origin access**

3. Cookie attributes (`Secure`, `HttpOnly`, `SameSite`, optional shared domain, `__Secure-` prefix) are set deliberately from settings and documented in `.env.example`. The target layout is the owner's own domain with the web app on Vercel and the API on Render, on two subdomains sharing one cookie domain (D1, option A). The same code also works through a Vercel `/api` rewrite (option B) so the default `vercel.app` and `onrender.com` addresses can be used in the meantime.
4. CORS allows exactly the listed `https` origins in production, with credentials; unknown origins get no CORS headers. `CORS_ORIGIN` and better-auth's `trustedOrigins` come from one place. As defence in depth, a state-changing request (POST, PUT, PATCH, DELETE) that carries an `Origin` header outside that list is refused, because cookies on a shared domain are also sent from sibling subdomains. Requests with no `Origin` (server to server, such as a payment webhook) are not affected.
5. Session lifetime and refresh are set explicitly (not left at library defaults) and written down.

**C. Sign-in rules**

6. Portals are enforced on the server (Decision D5): the student page refuses manager and admin accounts, the manager page refuses students and admins, the admin page admits only admins. A refusal sets no cookie and says which page to use.
7. One password policy (minimum 8) for students and managers, in the server schema and in the forms.
8. **Student sign-up, school email only (D3).** A student can register only with an email on the domain of a school that is onboarded (`schools.email_domain`, exact match; the admin Schools page already manages these). School student addresses look like `name@<prefix>.<school>.edu.gh` (or `.tg` and so on), so the admin enters that exact domain. Enforced on the server in the student sign-up path, with a clear message when the school is not onboarded. If an optional "request your school" link is configured (`VITE_SCHOOL_REQUEST_URL`, for example a form you create), the message links to it so a student can ask for their school to be added. Manager sign-up is not affected. Existing accounts are not affected.
9. **Email verification (D2).** Sign-up sends a verification email (the link expires after 24 hours; a resend is available and rate limited). Verification is a step in the student onboarding flow right after sign-up ("check your email", with a skip, so the journey stays smooth), and the person can still sign in and browse without verifying. They cannot pay or book until verified: the server refuses with a clear code, and the app shows a "verify your email" notice on the dashboard and at the payment step, with a resend button. The seeded demo accounts are marked verified so development is not blocked.
10. **Google and Microsoft sign-in dropped (D4).** The buttons are removed from the student and manager pages, and `MICROSOFT_*` and the unused `ALLOWED_EMAIL_DOMAIN` are removed from `.env.example`. It returns later as its own module, if wanted.
11. **Deferred verification list.** Everything that can only be proven on the real deployment is written to `docs/post-deployment-verification.md` as it comes up, with how to check it. It is run as one pass after deployment (see `docs/WORKFLOW.md`).

**D. Logging**

12. One structured logger: readable in development, one JSON line per event in production. Every request gets an id (also returned in an `X-Request-Id` header) and one access line (method, path without query string, status, time, user id if signed in).
13. No emails, passwords, tokens, cookies or Convex secrets in logs. A redaction list plus a test that proves the adapter secret and a reset token never reach the output, including through the error handler.
14. The "Success for user ..." chatter is removed. Errors keep their detail but carry the request id. A single hook is left where an error tracker can be plugged in later (the tracker itself is the operations module).

**E. Start-up safety**

15. On start-up in production the server checks its settings and refuses to run if a required one is missing, too short, a placeholder, or an `http` address where `https` is required. In development it warns. `.env.example` lists exactly what the code reads, and settings that nothing reads are removed.

**F. Tests and docs**

16. Replace the weak auth tests with real ones (wrong password gives 401, sign-up, sign-out clears the cookie, portal rules, school-email rule, verification gate, suspended accounts, role guards).
17. A set of "production-like" tests start the app with `NODE_ENV=production`, `https` addresses and proxy headers, and assert the cookie attributes, CORS answers (allowed, denied, preflight), and per-visitor rate limits with forged `X-Forwarded-For` headers.
18. `README`, `docs/ARCHITECTURE.md` (auth section) and `.env.example` describe the real setup, including the hosting layout, the proxy setting and the school-email rule.

## 4. Acceptance criteria

| Req | Shown by |
|---|---|
| 1, 2 | Tests: with `TRUST_PROXY=0` a forged `X-Forwarded-For` cannot reset the limit; with `TRUST_PROXY=1` two different client addresses get separate limits; server refuses to start in production without it |
| 3, 4, 5 | Production-like tests (17) print the exact `Set-Cookie` and CORS headers; a written table of the final values in the report |
| 6 | Browser check on the dev deployment: student details on the manager page, manager details on the student page, and an admin on either: all refused with the right message and no session; each on its own page works |
| 7 | Server and client tests; manager form rejects 7 characters |
| 8 | Tests and browser: sign-up with an onboarded school's email works; a personal email and an unknown school's email are refused with a clear message; manager sign-up with any email still works; domain match is exact |
| 9 | Tests and browser: sign-up sends the verification email (console fallback in development); the link verifies, and using it again afterwards is harmless; an unverified student gets the refusal code on pay and book, a verified one does not; resend is rate limited; notice shows in the app |
| 10 | Browser: no Google or Microsoft buttons on the student or manager page; `.env.example` has no `MICROSOFT_*` or `ALLOWED_EMAIL_DOMAIN` |
| 11 | The file exists and every "cannot verify yet" item from this module is on it with a way to check |
| 12, 13, 14 | Test run capturing the log output: no email, token, cookie or secret anywhere; request id present in log and header; a deliberately failing Convex call is logged without the secret |
| 15 | Tests: production start with each required setting missing fails with a clear message; development start works |
| 16, 17 | New tests pass; the old weak test file is gone |
| 18 | Review of the three documents against the code |
| All | Full-app regression (WORKFLOW section 4) with all seven journeys, results in `docs/reports/2026-12-29-auth-and-platform.md` |

**Honest limit.** Criteria 3 and 4 are proven here by simulation and on the dev deployment. They can
only be proven on your real domains once the API and web app are deployed. Per your decision they are
**not blocking**: they go on `docs/post-deployment-verification.md` and are worked through, and any
fix pushed, after you deploy. The same applies to the proxy hop count (requirement 2), the real
verification email arriving in an inbox (needs the mail provider, M3), and installing the app to a
phone's home screen from the real domain.

## 5. Scope

**Included:** everything in section 3.

**Not included (and where it goes):**

| Not in M2 | Goes to |
|---|---|
| Upgrading `better-auth` and other vulnerable packages | M0 (repo and security). I re-run the production-like tests after that upgrade |
| Health check, graceful shutdown, error-tracking service, uptime and backups | M5 (operations) |
| Real email delivery through a provider | M3. Verification emails are built and tested with the console fallback; real delivery is proven in M3 |
| Payments, webhook, refunds | M1 |
| Database indexes and pagination | M4 |
| Two-step verification (MFA) for admin accounts, account lockout beyond rate limits | Suggested addition to the backlog; your call |
| Actually deploying anything (you set up Render and Vercel) | M5, or earlier whenever you choose; the deferred list then runs |
| Onboarding more schools, a built-in waitlist, several email domains per school, matching subdomains automatically | Backlog. The admin Schools page already adds schools and their email domains (one exact domain per school) |
| Review of the app's look and feel so every page matches (owner request) | New backlog item **U1**, added to the status report; to be slotted into the module order |

## 6. Decisions

### Recorded 2026-12-29 (owner, by voice)

| # | Decision |
|---|---|
| D1 | The owner has bought a domain for both parts. The API runs on **Render** and the web app on **Vercel**, on two subdomains sharing one cookie domain (option A). The owner will set up the hosting; the domain name will be given when it is time. Until then the Vercel `/api` rewrite (option B) works on the default addresses. Verification on the real domain is deferred to after deployment. |
| D2 | **Option A.** Sign in freely; email verification is required before paying (and booking). Owner also asked for verification to be part of the onboarding flow so the customer journey feels seamless. |
| D3 | **Option B.** Students register only with the email of an onboarded school (the universities that have hostels around them on KayaCampus). Managers are not restricted. Owner confirmed (2026-12-29): student addresses are `<prefix>.<school>.edu.<country code>` (GH, TG, ...), so an exact domain per school is fine. A student whose school is not onboarded cannot register, but the message can point to a "request your school" link (read by the owner as a request-list option; the wording was unclear on the call). |
| D4 | **Option A.** Google and Microsoft sign-in are dropped for now: many schools with different security policies make onboarding each school's accounts hard. |
| D5 | **Yes.** Refuse the wrong portal instead of redirecting. |
| D6 | New item for the backlog: UI consistency review (U1). Test accounts that break can be recreated. |
| My calls | Confirmed ("you can use pino", "you can go"): `pino` logger, 7-day sessions refreshed daily, one branch. `pino-pretty` is added as a development-only dependency for readable logs. |
| Email provider | Needed for real verification and reset emails (M3). Owner will pay for one after a partner meeting; funding depends on the student incubator and similar opportunities. Until then emails print in the server console in development. |
| Home screen | Moving to the real domain means reinstalling the app on phones. Owner agreed; it is on the post-deployment list (D-8). |

Notes on the decisions, so nothing is assumed silently:

- **School-email rule.** It is an exact match on `schools.email_domain`, as the Schools page already works (a school whose students use a subdomain such as `st.school.edu` needs that exact domain added). It is checked when a student registers; existing accounts and the dev accounts keep working. A student whose school is not onboarded sees a clear "your school is not on KayaCampus yet" message and cannot register. No schema change is needed: the field and its index already exist.
- **Verification before paying** also needs working email delivery in production. Until the mail provider is set up (M3) students could not verify in production, so real email delivery is a go-live gate (already on the list).
- **Home-screen app.** An installed web app belongs to the web address it was installed from. Moving to the real domain means reinstalling it; harmless before launch.

### Original options (kept for the record)

- **D1.** A: two subdomains of one domain you own. B: Vercel forwards `/api` to the Render API (works on the default `vercel.app` and `onrender.com` addresses, one extra hop, upload limits and proxy hop count to be measured). C: unrelated domains with `SameSite=None` (not recommended: browsers increasingly block these cookies and it adds request-forgery risk).
- **D2.** A: sign in freely, verify before booking or paying. B: verify before any sign-in. C: no verification.
- **D3.** A: any email, but verified. B: only emails from an onboarded school's domain.
- **D4.** A: remove the Google and Microsoft buttons. B: keep "coming soon". C: build the sign-in now.
- **D5.** Refuse the wrong portal instead of redirecting.

**My calls, not yet confirmed by you:** a structured logger library (`pino` and `pino-http`, a new dependency: the standard choice, fast, with built-in redaction); session length 7 days, refreshed daily; the module is built as one branch with small commits.

## 7. Impact

- **Files:** `server/auth.js`, `server/src/app.js`, `server/src/server.js`, the auth, users and payments controllers and the auth middleware (logging calls only), `server/src/middlewares/*`, new `server/src/config/env.js` and logger, the sign-in pages and sign-in client code, `.env.example`, three docs.
- **New settings:** `TRUST_PROXY`, `COOKIE_DOMAIN` (for the shared-domain layout), `LOG_LEVEL`. `ALLOWED_EMAIL_DOMAIN` and `MICROSOFT_*` are removed from `.env.example` (your own `server/.env` is not touched; you can delete those lines).
- **Convex:** no schema change. Checked: `users.emailVerified` and `schools.email_domain` (with its index) already exist. If that turns out wrong I will stop and ask. Verification tokens use the existing verifications table.
- **Dependencies:** `pino` and `pino-http` added (server).
- **Cannot be undone:** nothing in the code. Changing cookie names or the cookie domain signs everyone out once; harmless now, notable after launch.
- **No production or Convex deployment changes** are made by this module.

## 8. Risks and unknowns

1. **Real-domain behaviour is unverifiable until deployment.** Accepted by the owner: simulation tests now, items on `docs/post-deployment-verification.md`, worked through and fixed after deployment. The go-live checklist keeps them open until proven.
2. **Wrong proxy hop count.** Too low: everyone shares one limit. Too high: addresses can be faked. The value must be confirmed against the actual host.
3. **Secret in error output.** I believe Convex argument errors can echo the adapter secret into logs; I will first reproduce it, then fix and test it. If it reproduces, it also affects today's logs.
4. **Logging touches nine files.** The 316 existing tests guard against accidental changes; I will keep changes mechanical.
5. **Portal enforcement and verification** could lock the existing demo accounts out of the "wrong" page or out of paying. Per the owner, new test accounts can be created if needed; I will first mark the seeded demo accounts verified.
6. **School-email rule needs good data.** If a school's real student domain is missing or wrong in the Schools page, those students cannot register. Domains must be checked per school when onboarding.
7. **Verification needs real email.** Until the mail provider exists (M3), verification can only be tested with the console fallback.
8. **Order.** You asked to start with M2 ahead of M0 and M1. That is fine, with two consequences: the leaked secrets are still unrotated, and there is no CI yet, so I will run the full checks by hand. The `better-auth` upgrade in M0 may change cookie or address options, so the production-like tests are re-run then.

## 9. Size and order of work

Medium: about 1 to 2 working sessions plus the regression. Order:

1. Settings check and logger (foundation, touches the most files).
2. Proxy and client address (requirements 1, 2).
3. Cookies, CORS, session settings and production-like tests (3, 4, 5, 17).
4. Portal enforcement and password policy (6, 7).
5. School-email rule, email verification and its gate, removal of the social buttons (8, 9, 10).
6. Replace the weak tests, write docs, fill in the deferred list, run the full regression, changelog and report (11, 16, 18).

Each step ends with the test suites passing; the full-app regression runs at the end.
