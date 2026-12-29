# Restructuring log sheet

The running record of the restructuring described in
[`docs/plans/2026-12-29-restructure.md`](../plans/2026-12-29-restructure.md). One row per step, and under
each step the list of files it moved. It is filled in **while the work happens**, never afterwards from
memory. The analysis is in [`docs/reports/2026-12-29-restructure.md`](../reports/2026-12-29-restructure.md).

Branch: `chore/restructure` · Baseline commit: `551a73d` (last commit before this work) · Opened: 2026-12-29

Status values: `planned`, `in progress`, `done`, `blocked`, `skipped (reason)`.

## How each step is recorded

For every step the row below gets: the commit, the date and time it finished, and the result of the
five checks. The moved files are listed in the "Move list" for that step (old path, new path, how much of
the file changed). A step is `done` only when all checks are `pass`.

Checks, run after every step:

| Code | Check |
|---|---|
| T | Server tests and client tests: counts equal to the baseline (plus the new safeguards), all passing |
| C | `tsc -b` clean, lint no worse than 24 problems, production build succeeds |
| R | Route inventory (`node server/scripts/route-inventory.mjs`) identical to `restructure-route-inventory-before.txt` |
| M | "Mechanical only": every moved file equals its old version once import lines are ignored |
| B | Server starts and reaches Convex (server steps), or the app builds and loads (client steps) |

## Baseline (before any code move)

| Item | Value |
|---|---|
| Server tests | 413 passed, 45 files |
| Client tests | 24 passed, 4 files |
| `tsc -b` | clean |
| Client lint | 24 problems (23 errors, 1 warning) |
| Client build | OK, main bundle 299 kB |
| API routes | 73 lines in `restructure-route-inventory-before.txt` |
| Tracked files | 352 |

## Steps

| # | Step | Status | Commit | Finished | T | C | R | M | B | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | Documentation moved under `docs/` (index, `api/`, `changelog/`, `logs/`, `archive/`) | done | `f4552c5` | 2026-12-29 | n/a | n/a | n/a | n/a | n/a | Docs only. `CHANGELOG.md` and two reports are moved but not committed yet (they mention the leaked secrets) |
| 1 | Safeguards: route inventory script and baseline, load-every-file test, mechanical-only check, mock-path check | in progress | | | | | | | | Script and baseline done; the two checks and the test are not written yet |
| 2 | Server: sign-in setup into `src/auth` | planned | | | | | | | | |
| 3 | Server: email and integrations (`src/email`, `src/integrations`) | planned | | | | | | | | |
| 4 | Server: `utils` emptied, `loadEnv` into `config`, `Amenities.*` lower-cased | planned | | | | | | | | Case-only rename: two-step move |
| 5 | Server: tests mirrored under `tests/<area>/` | planned | | | | | | | | `vi.mock` paths change depth |
| 6 | Client: pages into `pages/auth` and `pages/student` | planned | | | | | | | | 40 lazy imports in `App.tsx` |
| 7 | Client: components grouped into `layout`, `hostel`, `booking`, `account`, `shared` | planned | | | | | | | | |
| 8 | Client: `lib` split into `api`, `hooks`, `lib`; `data/managerBookings` into `hooks` | planned | | | | | | | | 148 `@/lib` imports in 65 files |
| 9 | Root commands (`package.json`), layout in `docs/ARCHITECTURE.md` section 9, `docs/README.md`, root README | planned | | | | | | | | |
| 10 | Full regression (51 browser checks, live smoke), report "after", log closed | planned | | | | | | | | |

## Move lists

Filled in per step. Format: `old path -> new path` · similarity after the import edits.

### Step 0: documentation (done)

| Old path | New path | Similarity |
|---|---|---|
| `ARCHITECTURE.md` | `docs/ARCHITECTURE.md` | links edited |
| `server/API_ENDPOINTS.md` | `docs/api/API_ENDPOINTS.md` | links edited |
| `server/TEST.md` | `docs/api/TEST.md` | 100% |
| `server/test-results.md` | `docs/logs/test-results.md` | 100% |
| `implementation_plan.md` | `docs/archive/implementation_plan.md` | 100% |
| `CHANGELOG.md` (not yet tracked) | `docs/changelog/CHANGELOG.md` | n/a |

### Step 2: server sign-in setup (planned)

| Old path | New path |
|---|---|
| `server/auth.js` | `server/src/auth/auth.js` |
| `server/auth-convex-adapter.js` | `server/src/auth/convexAdapter.js` |
| `server/auth-convex-adapter.test.js` | `server/tests/auth/convexAdapter.test.js` (moved with step 5) |

### Step 3: server email and integrations (planned)

| Old path | New path |
|---|---|
| `server/src/utils/mailer.js` | `server/src/email/mailer.js` |
| `server/src/emails/layout.js` | `server/src/email/layout.js` |
| `server/src/emails/templates.js` | `server/src/email/templates.js` |
| `server/src/emails/events.js` | `server/src/email/events.js` |
| `server/src/utils/panoService.js` | `server/src/integrations/pano.js` |
| `server/src/utils/convexStorage.js` | `server/src/integrations/convexStorage.js` |

### Step 4: server `utils`, `loadEnv`, amenities (planned)

| Old path | New path |
|---|---|
| `server/src/utils/asyncHandler.js` | `server/src/lib/asyncHandler.js` |
| `server/src/utils/passwordReset.js` | `server/src/modules/auth/passwordReset.js` |
| `server/src/loadEnv.js` | `server/src/config/loadEnv.js` |
| `server/src/modules/amenities/Amenities.schema.js` | `.../amenities.schema.js` |
| `server/src/modules/amenities/Amenities.service.js` | `.../amenities.service.js` |
| `server/src/utils/*.sql`, `migrations/` | deleted in M0, not moved here |

### Step 5: server tests (planned)

| Old path (`server/tests/`) | New path (`server/tests/`) |
|---|---|
| `auth.test.js`, `auth.signup.test.js`, `passwordReset.test.js` | `auth/` |
| `env.test.js`, `logger.test.js`, `errorHandler.test.js`, `minResponseTime.test.js`, `production.config.test.js`, `production.cookies.nodomain.test.js`, `app.test.js` | `config/` |
| `emails.events.test.js`, `emails.templates.test.js`, `emails.triggers.test.js` | `email/` |
| `convexStorage.test.js` | `integrations/` |
| `adminData.routes.test.js`, `amenities.service.test.js`, `bookings.test.js`, `complaints.test.js`, `complaints.controller.test.js`, `hostels.test.js`, `hostels.controller.test.js`, `reviews.test.js`, `roomTours.routes.test.js`, `rooms.test.js`, `rooms.controller.test.js`, `users.test.js` | `modules/` |
| `server/src/modules/users/profileCompleteness.test.js` | `modules/` |
| `setup.js` | stays |

### Step 6: client pages (planned)

| Old path (`client/src/pages/`) | New path |
|---|---|
| `Login.tsx`, `AdminLogin.tsx`, `ForgotPassword.tsx`, `ResetPassword.tsx`, `VerifyEmail.tsx` | `auth/` |
| `Home.tsx`, `Explore.tsx`, `HostelDetail.tsx`, `Saved.tsx`, `Profile.tsx`, `Settings.tsx`, `Notifications.tsx`, `ManageBookings.tsx`, `BookingDetail.tsx`, `Booking.tsx`, `PaymentDetails.tsx`, `BookingConfirmed.tsx`, `LivePreview.tsx` | `student/` |
| `NotFound.tsx`, `manager/`, `admin/` | stay |

### Step 7: client components (planned)

| Old path (`client/src/components/`) | New path |
|---|---|
| `Layout`, `AdminLayout`, `ManagerLayout`, `TopNav`, `DesktopSidebar`, `ManagerSidebar`, `BottomNav`, `AdminBottomNav`, `ManagerBottomNav` | `layout/` |
| `HostelCard`, `HostelDetailsOverlay`, `HostelReviews`, `FilterModal` | `hostel/` |
| `BookingProgress`, `SelectedUnitCard` | `booking/` |
| `ProfileCompletionBanner`, `VerifyEmailBanner`, `VerifyEmailStep` | `account/` |
| `Logo`, `ModeToggle`, `HelpDesk`, `InstallPrompt`, `NotificationsDropdown`, `MessageCard`, `theme-provider`, `RoleProtectedRoute`, `LegacyRedirect`, `RouteTitle` | `shared/` |
| `admin/AdminUI`, `ui/*` | stay |

### Step 8: client lib and data (planned)

| Old path (`client/src/`) | New path |
|---|---|
| `lib/apiClient.ts` (+ test), `lib/auth.ts`, `lib/adminApi.ts`, `lib/complaints.ts`, `lib/reviews.ts`, `lib/paystack.ts` | `api/` |
| `lib/useResendVerification.ts`, `lib/useSessionConfirmed.ts` | `hooks/` |
| `data/managerBookings.ts` | `hooks/managerBookings.ts` |
| all other `lib/*` | stay in `lib/` |
| `data/hostels.ts` | deleted in M0, not moved here |

## Decisions log

| Date | Decision | By |
|---|---|---|
| 2026-12-29 | Documentation moved under `docs/`; changelog in its own folder; logs in `docs/logs/`; root README stays | Owner request |
| 2026-12-29 | Branch `chore/restructure` created for this work | Owner request |
| | Scope level, top-level names, timing, test layout (D1 to D7 in the plan) | **Waiting for the owner** |

## Issues log

| Date | Step | Issue | Resolution |
|---|---|---|---|
| | | none yet | |

## Verification log

Command output summaries are pasted here after each step (counts, not full output).

| Date | Step | Server tests | Client tests | tsc | Lint | Build | Route diff | Notes |
|---|---|---|---|---|---|---|---|---|
| 2026-12-29 | baseline | 413 / 45 files | 24 / 4 files | clean | 24 | 299 kB | n/a | taken before any code move |
