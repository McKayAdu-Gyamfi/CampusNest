# Post-deployment verification list

Things that cannot be proven on a development machine and can only be checked once the API (Render)
and the web app (Vercel) are deployed on the real domain. Each module adds its items here when it
finds one. After deployment this list is worked through in one pass: each item is checked, fixed if
it fails, and marked with the date and the result.

How it is used (see `docs/WORKFLOW.md`):

- An item is added when a module cannot verify something before deployment. It says what to check, how, and what "passing" looks like.
- A module is allowed to finish with items on this list. It is not allowed to hide them: the module report links here.
- All items must be checked, and passing, before go-live.

Status: `open`, `passing`, `failing (fix in progress)`.

## From M2: auth and platform (added 2026-12-29)

| # | Item | How to check | Passing means | Needs | Status |
|---|---|---|---|---|---|
| D-1 | Session cookie works across the real web and API addresses | Sign in on the deployed web app; open the browser's storage view; reload; call a signed-in page | Cookie present with `Secure`, `HttpOnly`, the expected `SameSite` and domain; reload keeps the session; no "Unauthorized" | Deployed API and web app on the real domain | open |
| D-2 | Cookies in Safari and on iPhone | Same as D-1 in Safari desktop and on an iPhone, including the installed home-screen app | Signed in after reload and after closing and reopening the app | A real iPhone | open |
| D-3 | CORS from the real web address | From the deployed app, make a signed-in request; from a different origin (browser console on another site) make the same request | Real address works with credentials; other origin gets no CORS headers | Deployed hosts | open |
| D-4 | Proxy hop count (`TRUST_PROXY`) | Sign in from two different networks; read the address the server logs for each (request log) and trigger the limiter from one | The server sees each person's real address; one person's attempts do not use up another's limit; a forged `X-Forwarded-For` does not change the address | Deployed API; two networks (for example Wi-Fi and phone data) | open |
| D-5 | Real verification email arrives | Register a student with an onboarded school's email; check the inbox | Email arrives (not in spam), link opens the real domain and verifies; opening it again afterwards is harmless | Mail provider (M3); a real school mailbox | open |
| D-6 | Password reset email and link on the real domain | Request a reset from the deployed app | Email arrives, link lands on the real reset page, reset works once | Mail provider (M3) | open |
| D-7 | Paying is blocked until verified, allowed after | Unverified student tries to pay; verify; pay in Paystack test mode | Refused with a clear message, then succeeds | Deployed app; Paystack test keys | open |
| D-8 | Install to home screen from the real domain | Open the deployed app on a phone, install it. Anyone who installed it from a development or default address must remove it and install again from the real domain | Install prompt works; the installed app opens signed in | A phone; HTTPS on the real domain | open |
| D-9 | Uploads through the web host (only if the `/api` rewrite on Vercel is used) | Upload a large hostel photo and a tour photo set | Uploads succeed at the largest size the app allows, or the limit is documented | Deployed app | open |
| D-10 | Cold start of the API on a sleeping plan (only on a free Render plan) | Wait for the API to sleep; sign in | Sign-in succeeds, with an understandable wait and no error | Deployed API | open |
| D-11 | Request ids and logs on the host | Make a request; read the host's log viewer | One structured line per request with the request id; no email, token, cookie or secret anywhere | Deployed API | open |
| D-12 | School email domains are right for each onboarded school | For every school on the admin Schools page, register a real student with a real address from that school | Registration is accepted, and the verification email arrives. A school whose students use more than one domain is noted (one exact domain per school is supported today) | Real school mailboxes; the Schools page filled in | open |
| D-13 | Sign-in limits on a shared campus network | From several devices on one campus Wi-Fi, sign in and sign up in a row | Real students are not locked out by the per-address limits (10 sign-ins per 15 minutes, 5 sign-ups per hour). If they are, raise the limits | Several devices on one network | open |
