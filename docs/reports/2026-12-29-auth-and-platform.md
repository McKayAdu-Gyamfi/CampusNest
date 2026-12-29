# Module report: auth and platform hardening (M2)

| | |
|---|---|
| Date | 2026-12-29 |
| Branch | `feat/auth-platform` (11 commits on top of `convex-tour-storage`, not pushed) |
| Brief | `docs/plans/2026-12-29-auth-and-platform.md` (approved by the owner on 2026-12-29) |
| Verdict | **Built and tested, including the live sign-up journey against the development deployment. Review findings (greeting, audit, missing changelog and report) are fixed. Checks that need the real domains are on `docs/post-deployment-verification.md`.** |

## 1. Summary

Sign-in, sessions and server behaviour no longer rely on running on `localhost`.

- **Cookies and cross-origin:** the session cookie is set deliberately (HttpOnly, `SameSite=Lax`, Secure with the `__Secure-` prefix in production, optional shared domain for `app.` and `api.` subdomains). CORS allows exactly the listed https origins, and a state-changing request from any other origin is refused, which matters because a cookie shared across subdomains is also sent from sibling subdomains.
- **Visitor address:** `TRUST_PROXY` says how many proxies to trust. Rate limits and the address stored on a session now use an address a visitor cannot forge. better-auth alone would have read the first, visitor-supplied entry of `X-Forwarded-For`.
- **Sign-in pages:** the server refuses the wrong page: a student, manager or admin account only signs in on its own page. A refusal opens no session and sends no cookie.
- **Students:** register only with an email on an onboarded school's domain, and must verify their email before they can pay or book. Verification is a step in onboarding and a notice on Home and at the payment step.
- **Logging and start-up:** one structured logger with a request id on every response; logs cannot carry cookies, tokens, emails or the server's secrets. Production refuses to start with a missing or weak setting.
- **Dropped:** Google and Microsoft sign-in buttons.

Two things I found along the way that were not in the brief, both fixed: better-auth's callback-URL check switches itself off when `TEST` is set (vitest sets it), so the open-redirect test had to run in a production-like mode; and my first version showed "Validation failed" for a too-short password, which the regression caught.

### Follow-up fixes (review findings, same day)

| Finding | Resolution | Evidence |
|---|---|---|
| The home page greets everyone as "Sarah" | The greeting uses the signed-in student's own first name, and plain "Welcome back" when there is no name (desktop and phone) | `firstName` helper with 5 tests; browser: "Welcome back, Ama" for the demo student and for a freshly registered student, and no hard-coded greeting name is left in the code |
| `npm audit` lists 3 critical issues on the server and 2 in the web app | **Server: 0 critical** (3 before). **Client: 0 critical** (2 before). `better-auth` 1.5.5 to 1.7.32 clears its critical and high advisories; `proxy-addr` 2.0.7 to 2.0.8 (IP spoofing through an IPv4-mapped trust subnet; our numeric `TRUST_PROXY` does not use that code path, but it is patched anyway); client `cross-spawn` and `vite` raised. The third server critical was `vite`, reported only because a fresh lockfile marked the test tools as production packages: `server/.npmrc` (`legacy-peer-deps=true`) keeps them dev-only, with no version changes | Production audit: server 20 to **11** (0 critical, 9 high), client 29 to **24** (0 critical, 14 high). All 413 server tests pass on the new `better-auth`, and the live regression below passes against the real Convex adapter |
| The changelog and the report are missing | Both are committed on the branch: `docs/changelog/CHANGELOG.md` and this report | This file |

The remaining high findings (`nodemailer` needs a major upgrade, `convex`, `zod`, `multer`, `axios`,
`body-parser`, `path-to-regexp`, `ws` and others on the server) stay with the dependency work in M0, in
its own pull request with its own regression, as the workflow requires.

## 2. Acceptance criteria

| # | Requirement | Result | Evidence |
|---|---|---|---|
| 1 | `TRUST_PROXY` setting, required in production | Met | `env.test.js` (parsing, missing value stops a production start, including a real `node` process run) |
| 2 | One trusted client address for all limiters and the session | Met in simulation | `production.config.test.js`: forged left part of `X-Forwarded-For` does not reset the limit, a second real visitor has their own allowance, no proxy means the header is ignored, the stored session address is the trusted one. **Real hop count: D-4** |
| 3 | Deliberate cookie attributes from settings | Met in simulation | Tests print and assert `Set-Cookie` (Secure, HttpOnly, SameSite=Lax, `__Secure-`, `Domain` when set, none when not, `Max-Age=604800`, cleared on sign-out). **Real domains: D-1, D-2** |
| 4 | CORS exact origins; origin guard | Met | Preflight for the web origin; no CORS headers for other, lookalike, `http` or `null` origins; POST from an unlisted or sibling origin gets `403 ORIGIN_NOT_ALLOWED`; reads and origin-less requests pass. Live API check on the dev deployment agrees. **Real domains: D-3** |
| 5 | Session lifetime explicit | Met | 7 days, renewed daily, in `auth.js`; `Max-Age` asserted |
| 6 | Portals enforced on the server | Met | 16 tests in `auth.test.js`; live API (9 account and page combinations); browser: each wrong combination refused with the right message, link and no cookie |
| 7 | One password rule (8) | Met | Server schemas for sign-up, manager registration and admin creation; the sign-up form checks it before sending (browser-verified) |
| 8 | School-email sign-up | Met in tests; **live check pending** | 7 route tests (accepted, case-insensitive, another country, personal email, unknown school, lookalike and parent domains, manager unaffected, raw path cannot bypass); 4 Convex tests. The browser run used a mocked response because the Convex function is not on the dev deployment yet (see section 6) |
| 9 | Email verification | Met | Round trip tested (send, open link, verified, reuse harmless, tampered link, hostile redirect refused, resend and its limit, public endpoint closed, payment and booking gate, a student cannot mark themselves verified); browser: banner, resend, real link from the dev console, verified page, banner disappears, payment step stops "Finish booking", onboarding step. The link is a signed 24-hour token, not single-use (reuse is harmless) |
| 10 | Social sign-in removed | Met | Browser: no Google or Microsoft text on the student sign-in form; `.env.example` cleaned |
| 11 | Deferred verification list | Met | `docs/post-deployment-verification.md`, 13 items |
| 12 | Structured logger, request id, access line | Met | `logger.test.js` (14 tests); a real access line inspected; `X-Request-Id` seen on live responses |
| 13 | No emails, passwords, tokens, cookies or secrets in logs | Met | Tests: query strings, cookies, authorization headers, reset-link token in the path, adapter secret inside an error message, well-known field names. The live dev log was searched for the demo emails and secret names: none |
| 14 | No success chatter; hook for an error tracker | Met | All 56 `console` calls removed; one `logger` module is the single place to plug a tracker in (M5) |
| 15 | Start-up settings check | Met | 26 tests; production exits with a clear message and never prints a value |
| 16 | Real auth tests | Met | `auth.test.js` and `auth.signup.test.js` replace the file that passed on 404 and 500 |
| 17 | Production-like tests | Met | `production.config.test.js` and `production.cookies.nodomain.test.js` (15 and 2 tests) |
| 18 | Docs match the code | Met | `docs/ARCHITECTURE.md` section 3, `docs/api/API_ENDPOINTS.md`, both `.env.example` files. The root `README.md` is still wrong (Supabase) and belongs to M0 |

**Changes to the approved brief during the build** (none needed re-approval; each is small and inside a requirement):
- `pino-pretty` added as a development-only dependency for readable logs (you approved `pino`).
- Admin creation also uses the 8-character rule (it checked 6).
- The sign-in page shows the first field message of a rejected form instead of "Validation failed".
- An optional `VITE_SCHOOL_REQUEST_URL` link in the "school isn't on KayaCampus yet" message (my reading of your answer, see section 6).

## 3. Regression results

**Automated (final run, 2026-12-29, after the dependency changes)**

| Check | Result |
|---|---|
| Server tests | **413 passed** (45 files). Started at 316 |
| Client tests | **29 passed** (5 files). Started at 22 |
| `tsc -b` (client) | Clean |
| Client lint | 24 problems (23 errors, 1 warning): **unchanged from the start of the module**; none in the new files |
| Client build | OK, main bundle 311 kB (299 kB before the `vite` upgrade, 291 kB at the start of the module) |
| `npm audit --omit=dev` | **Server 11 (0 critical, 9 high, 2 moderate); client 24 (0 critical, 14 high, 9 moderate, 1 low).** At the start of the module: server 14 (2 critical), client 29 (2 critical) |
| Live API smoke test (dev deployment) | Portal matrix, origin guard, request id and CORS headers as designed |

**Journeys** (headless Chromium against the real servers and the dev deployment, Paystack in test mode; the machine was under heavy load, so waits were long). Two full passes: the first on the original dependencies (51 checks), the second after the dependency upgrade.

| # | Journey | Result |
|---|---|---|
| 1 | Student: sign up, sign in, search, book, pay | **Mostly.** Live sign-up with a real school rule (temporary test school, now removed): off-domain, parent-domain, subdomain and personal addresses refused; an on-domain address registered, was taken through avatar and "check your email", could not start a payment while unverified, verified from the emailed link, saw "Welcome back, Ama" and no notice, and was then stopped only by the profile gate. Search and hostel pages load. **Paying through the Paystack popup was not run** |
| 2 | Manager approves and declines | **Not re-run.** Manager sign-in and dashboard load; booking handling is untouched apart from the verification gate on creation |
| 3 | Enquiry and reply | **Not re-run** (code untouched) |
| 4 | Admin moderation | **Partly.** Admin sign-in, Users, Schools and Hostels pages load; suspend and reactivate through the admin API (suspended student's session ended, sign-in refused with `ACCOUNT_SUSPENDED`, sign-in works again after reactivation) and both actions are in the audit log. Hostel approval and review removal were not re-run |
| 5 | Forgot and reset | **Passed for students** in a browser on the upgraded `better-auth`: generic answer, 1.5 s floor, emailed link through the API to the reset page, new password works and the old one does not, the used link is refused, unknown and admin addresses get the same answer and no email. Manager variant not re-run |
| 6 | Sessions and guards | **Passed** twice. Sign-out, protected page goes to sign-in with no "Unauthorized" screen, student sent away from `/manager/*`, every wrong sign-in page refused with no cookie |
| 7 | Phone-sized screen and install | **Partly.** No horizontal scroll on sign-in, the form, the verify page or Home. Install-to-home-screen not tested here: D-8 |

Browser and API checks run on the upgraded dependencies: 26 + 17 + 15 = 58, all passing (in the third
set, one setup step reported a duplicate because the test school had been created by an interrupted
earlier run; the school was then removed together with the test student, leaving the development
deployment as it was). Journeys 2 and 3 and the approval part of 4 are the first things the next
module's regression should cover.

## 4. App analysis

**Module status after M2**

| Area | Before | Now |
|---|---|---|
| Sessions and cookies | Works on localhost; production behaviour unknown | Deliberate and tested in production-like mode; real domains pending (D-1 to D-4) |
| Rate limits | Per address, would be shared behind a proxy | Per real visitor once `TRUST_PROXY` is right; campus-wide sharing is a risk (D-13) |
| Student sign-up | Any email, no verification | School email only; verification before paying |
| Sign-in pages | Client-side hints only | Server-enforced |
| Logging | 56 `console` calls printing emails | Structured, redacted, request ids |
| Deployment safety | Starts with anything | Production refuses a bad setting |
| Payments, webhook, refunds | Unchanged | Unchanged (M1). Only the verification gate was added in front of `initialize` and booking creation |
| Email | Sign-up, receipt, manager and reply emails | Plus verification. No real provider yet (M3) |

**New risks and observations**

1. **Campus Wi-Fi.** Sign-in is limited to 10 per 15 minutes and sign-up to 5 per hour *per address*. Students on one campus network share an address. Raise the limits or key sign-in on the account as well. Not changed here; on the post-deployment list (D-13).
2. **Two emails at sign-up** (welcome and verification). Fine for now; M3 can merge them.
3. **Verification needs real email in production.** Until a provider is set up, no student can verify there, so none can pay. Already a go-live gate.
4. **School domains are exact and one per school.** A school whose students use two domains needs two entries, which the data model does not allow yet (backlog). D-12.
5. **The verification link is not single-use.** It is a signed token valid for 24 hours; opening it again after verifying does nothing. The brief originally said "works once"; the library does not work that way and the difference is harmless.
6. **`vitest` flagged as production in the lockfile.** Fixed here with `server/.npmrc`. Without it, `npm ci --omit=dev` on the host would install the test tools.
7. **Test environment trap.** better-auth relaxes its own origin check when `TEST=true`, which vitest sets. Tests that mean to behave like production must unset it; the production-like tests do.
8. **Home page said "WELCOME BACK, SARAH"** for every student (hard-coded). Fixed here.
9. **Secrets handling and repository clean-up** are tracked in module M0.

**Repository health:** `.git` 416 MB (unchanged; M0). Server tests 413, client tests 24. The untracked `RoomFloorPlan.tsx` and `persistedStore.ts` were left alone.

## 5. Remaining work

Unchanged order: M0 (repo and secrets, including the dependency and lockfile fix), M1 (payments), M3 (email), M4 (admin and manager verification, indexes), U1 (UI consistency), M5 (operations and launch, then the post-deployment pass).

New items from this module:
- Several email domains per school, or subdomain matching (backlog).
- A built-in "request my school" list, if the optional link is not enough (backlog).
- Admin two-step verification and per-account sign-in lockout (suggested earlier, still your call).
- Merge the welcome and verification emails (M3).

## 6. Decisions and actions needed from you

1. **Done by you:** the new Convex function is deployed to the development deployment (the live sign-up journey above ran against it).
2. **Add your schools with their exact student email domain** on the admin Schools page. The development deployment has none right now, so no student can register there until you add one. Students from a school that is not listed cannot register.
3. **Optional:** create a form where students can ask for their school to be added, and put its link in `VITE_SCHOOL_REQUEST_URL` (client). I read "keep the Google…" on the call as this; tell me if you meant something else.
4. **When you set up Render and Vercel,** use `server/.env.example` and `client/.env.example`: `TRUST_PROXY` (1 or 2, to be measured), `COOKIE_DOMAIN`, https addresses, secrets of 32+ characters. The server refuses to start if one is wrong, and says which.
5. **Merge:** nothing has been pushed. Review `feat/auth-platform` and push it; the merge is what closes the module.
6. **Next module:** your call (M0 is still my recommendation).
