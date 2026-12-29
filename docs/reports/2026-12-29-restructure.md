# Module report: project restructuring

| | |
|---|---|
| Status | **Draft: the "before" half only.** Sections 3 to 6 are completed when the work is done |
| Date opened | 2026-12-29 |
| Branch | `chore/restructure` |
| Plan | [`docs/plans/2026-12-29-restructure.md`](../plans/2026-12-29-restructure.md) |
| Log sheet | [`docs/logs/restructure-log.md`](../logs/restructure-log.md) |
| Verdict | *Not yet.* Nothing in the code has been moved; only the documentation move (step 0) is done |

## 1. Summary

*To be written at the end.* Intended content: what moved, in how many commits, whether behaviour is
proven unchanged, and what the structure looks like now.

Step 0 is complete: all documentation now lives under `docs/` (index in `docs/README.md`), the changelog
has its own folder (`docs/changelog/`), and log-type files have `docs/logs/`. The root `README.md` stays at
the root. This is commit `f4552c5`.

## 2. Structure before the restructuring (baseline, 2026-12-29)

**Repository**

| Measure | Value |
|---|---|
| Tracked files | 352 (before step 0 moved the documents, the root held 9 loose files and folders besides `client`, `server`, `docs`) |
| Loose files at the root that are not documents | `.env`, `.vscode/settings.json`, `package-lock.json`, `yarn.lock`, `test_upload.html`, a tracked `node_modules/.yarn-integrity`, the `temp-pano-api` link (M0 handles these) |
| One command to test, lint or build everything | none |

**Server** (154 tracked files)

| Measure | Value |
|---|---|
| Files at the `server/` root | 10 (`auth.js`, `auth-convex-adapter.js` and its test, `refactor.js`, `tmp-api-test.js`, config files) |
| Files importing the sign-in setup from outside `src/` | 15 |
| Imports reaching three or more folders up | 16 |
| `src/utils` | 8 files, 5 unrelated jobs, 4 of them dead Supabase SQL |
| Email code | 2 folders (`src/emails`, `src/utils/mailer.js`) |
| Modules | 14; one folder with capitalised file names (`Amenities.*`); `payments`, `notifications`, `audit` are a single routes file each |
| Test locations | 4: `server/tests` (26 test files plus `setup.js`), `server/convex` (17), `src/modules/users` (1), `server/` root (1) |
| Tests that mock a module by path (`vi.mock`) | 27 calls |
| Largest source files (lines) | `rooms.controller.js` 249, `hostels.controller.js` 205, `auth.controller.js` 186, `emails/templates.js` 181 |

**Client** (173 tracked files)

| Measure | Value |
|---|---|
| `src/pages` | 19 files at the top level (13 student pages, 5 sign-in pages, `NotFound`), 20 in `manager/` and `admin/` |
| `src/components` | 28 files in one folder, plus `admin/` (1) and `ui/` (5) |
| `src/lib` | 28 files in one folder (API calls, hooks and pure helpers mixed) |
| `src/data` | 2 files: `hostels.ts` (imported by nothing) and `managerBookings.ts` (a React hook) |
| `@/lib/...` imports | 148 in 65 files |
| Lazy page imports in `App.tsx` | 40 |
| Largest files (lines) | `Login.tsx` 663, `HostelDetailsOverlay.tsx` 571, `ManagerProfile.tsx` 490, `ManagerPropertyDetail.tsx` 400 |

**Health at the baseline** (the numbers every step is compared with)

| Check | Value |
|---|---|
| Server tests | 413 passed, 45 files |
| Client tests | 24 passed, 4 files |
| `tsc -b` | clean |
| Client lint | 24 problems (23 errors, 1 warning) |
| Client build | OK, main bundle 299 kB |
| API routes | 73 (listed in [`restructure-route-inventory-before.txt`](../logs/restructure-route-inventory-before.txt)) |

## 3. What changed

*To be completed from the log sheet:* number of files moved per step, commits, anything that was not a
pure move and why.

## 4. Regression results

*To be completed:* the five checks (tests, `tsc`/lint/build, route inventory, mechanical-only, start-up)
for every step, and the repeat of the 51 browser checks from the M2 regression with a line-by-line
comparison.

## 5. Structure after the restructuring

*To be completed:* the same measures as section 2, side by side.

| Measure | Before | After |
|---|---|---|
| Tracked files | 352 | |
| Files at the `server/` root | 10 | |
| Imports three or more folders up (server) | 16 | |
| Test locations (server) | 4 | |
| Files in `client/src/components` (top level) | 28 | |
| Files in `client/src/lib` (top level) | 28 | |
| Files at the top level of `client/src/pages` | 19 | |
| Server tests / client tests | 413 / 24 | |
| API routes | 73 | |
| Lint problems | 24 | |
| Main bundle | 299 kB | |

## 6. Remaining work and decisions

*To be completed.* Open decisions at the time of writing are D1 to D7 in the plan.

## 7. Notes

- A route inventory script, `server/scripts/route-inventory.mjs`, was added as the first safeguard. It reads `app.js` and the route files and lists every method and path, so the API can be compared before and after.
- The baseline was measured on the `feat/auth-platform` state (commit `551a73d`), the last commit before this branch.
