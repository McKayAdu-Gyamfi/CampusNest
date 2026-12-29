# Module brief: Project restructuring

| | |
|---|---|
| Status | **Plan for your review. Nothing in the code has been moved yet** (only the documentation move, step 0, is done and committed) |
| Written | 2026-12-29 |
| Branch | `chore/restructure` (created from `feat/auth-platform`; the real work is re-based onto `main` once it is up to date, see D3) |
| Log sheet | [`docs/logs/restructure-log.md`](../logs/restructure-log.md): every step and every moved file, filled in as the work happens |
| Report | [`docs/reports/2026-12-29-restructure.md`](../reports/2026-12-29-restructure.md): the "before" numbers are in already; the "after" is written at the end |

## 1. Goal

Make the project easy to find your way around, for you today and for the next contributor, **without
changing what the app does**. This is a moving-and-naming job, not a rewriting job: no behaviour, no URL,
no API route and no database change.

Why now: you are about to set up Render and Vercel, which bake the folder names into their settings, and
before payments work (M1) starts editing the same files. Moving things later costs more.

## 2. What is wrong with the structure today

Measured on 2026-12-29, details in the report.

| Area | Problem | Evidence |
|---|---|---|
| Whole repository | Documents were scattered (fixed in step 0). Loose files at the root. No single command to test, lint or build both apps | 352 tracked files; root has a stray `.env`, lockfiles, `test_upload.html`, a tracked `node_modules/.yarn-integrity` |
| `server/` | The sign-in setup (`auth.js`, `auth-convex-adapter.js` and its test) sits **outside** `src/`; 15 files reach it through `../../../` paths | 16 imports three or more levels up |
| `server/src/utils` | A grab bag: mail sending, the tour-service client, file storage, a password-reset rule, a helper, and four dead Supabase SQL files | 8 files, 5 unrelated jobs |
| `server/src/emails` + `utils/mailer.js` | Email code is split across two folders | 4 files |
| `server/src/modules` | Folders follow one pattern (routes, controller, schema), except a few; one folder uses capital letters (`Amenities.*`); `payments` and `notifications` are one file each | 14 modules |
| `server/tests` | 26 test files in one flat folder, next to 17 in `convex/`, one in `src/modules/users` and one at the `server/` root | 4 places |
| `client/src/pages` | Manager and admin pages have their own folders; the 13 student pages and the 5 sign-in pages are loose in the parent | 19 files at the top, 20 in sub-folders |
| `client/src/components` | 28 files in one folder: page shells, navigation, hostel cards, banners and generic pieces mixed | 28 flat |
| `client/src/lib` | 28 files in one folder: API calls, React hooks, and pure helpers mixed | 28 flat; `data/managerBookings.ts` is really a hook |
| Naming | The package is still called `carine_project`; the Supabase-era SQL and `data/hostels.ts` are dead | (M0 deletes these) |

## 3. Proposed structure

Folder names `client/` and `server/` stay (see D2). Everything below is a **move**; the only edits to
file contents are the lines that say where something is imported from.

**Server**

```
server/
  package.json  vitest.config.js  .env.example
  convex/                    unchanged (functions, schema, their tests beside them)
  scripts/                   seed scripts, email preview, route-inventory (new, see section 4)
  src/
    server.js  app.js
    config/                  env, logger, startup check, Convex client, loadEnv (moved in)
    auth/                    auth.js and convexAdapter.js (moved in from the server root)
    middlewares/             as today
    modules/                 one folder per feature: routes, controller, schema, service
                             (passwordReset.js moves in with auth; amenities files lower-cased)
    email/                   mailer, layout, templates, events (the two email folders joined)
    integrations/            pano (tour service), convexStorage
    lib/                     asyncHandler
  tests/                     mirrors src: auth/, config/, email/, integrations/, modules/ (+ setup.js)
```

**Client**

```
client/src/
  App.tsx  main.tsx  index.css
  pages/
    auth/      Login, AdminLogin, ForgotPassword, ResetPassword, VerifyEmail
    student/   Home, Explore, HostelDetail, Saved, Profile, Settings, Notifications, ManageBookings,
               BookingDetail, Booking, PaymentDetails, BookingConfirmed, LivePreview
    manager/   as today          admin/   as today          NotFound.tsx
  components/
    layout/    Layout, AdminLayout, ManagerLayout, TopNav, DesktopSidebar, ManagerSidebar,
               BottomNav, AdminBottomNav, ManagerBottomNav
    hostel/    HostelCard, HostelDetailsOverlay, HostelReviews, FilterModal
    booking/   BookingProgress, SelectedUnitCard
    account/   ProfileCompletionBanner, VerifyEmailBanner, VerifyEmailStep
    shared/    Logo, ModeToggle, HelpDesk, InstallPrompt, NotificationsDropdown, MessageCard,
               theme-provider, RoleProtectedRoute, LegacyRedirect, RouteTitle
    admin/ ui/ as today
  contexts/    as today
  api/         apiClient, auth, adminApi, complaints, reviews, paystack
  hooks/       useResendVerification, useSessionConfirmed, managerBookings (from data/)
  lib/         the pure helpers and domain helpers that remain (routes, utils, password, hostels, ...)
```

The `@/` import alias does not change, so most client edits are `@/lib/apiClient` becoming `@/api/apiClient`.

**Root:** a small `package.json` with one-line commands for both apps (`npm run test`, `lint`, `build`,
`check`), implemented with `npm --prefix`. No workspaces: separate lockfiles keep dependency resolution
exactly as it is.

About 100 files move or are renamed and about 110 files get import edits. The full old-to-new list, step
by step, is kept in the log sheet.

## 4. How it is done safely

1. **One area per step, one commit per step**, each commit containing moves and the import edits they cause and nothing else. Git records them as renames, so `git log --follow` and `git blame` keep working.
2. **The moves are scripted, not hand-made**, so a typo cannot slip in. The scripts are throwaway; the log sheet records what they did.
3. **A "mechanical only" check** after each step compares every moved file with its old version after ignoring the import lines. Any other difference fails the step.
4. **The server is plain JavaScript, so a wrong import is only found when it runs.** Two safeguards: a new test that imports every file under `server/src` (a broken path fails at once), and a check that no test still mocks a path that no longer exists (a mock of a missing path would quietly let a test reach the real database).
5. **The API is proven unchanged** with `server/scripts/route-inventory.mjs`, which lists all 73 routes. The list before and after must be identical. The client's route table is already covered by its tests.
6. **Full checks after every step:** server and client tests (counts must match), `tsc -b`, lint (must not exceed 24 problems), production build, and the server starting and reaching Convex.
7. **A last browser pass** repeats the 51 checks from the M2 regression, and the results are compared line by line.

## 5. Acceptance criteria

| # | Criterion | Shown by |
|---|---|---|
| 1 | Nothing about behaviour changed | Same test counts (server 413 plus the new load test, client 24), same `tsc -b`, lint not worse than 24, build succeeds with a bundle within 2% |
| 2 | The API is unchanged | Route inventory before and after is identical (73 lines) |
| 3 | The web routes are unchanged | Client route tests pass; browser regression gives the same 51 results as M2 |
| 4 | Moves are clean | `git diff -M` shows every moved file as a rename; the mechanical-only check passes for each; `git log --follow` works on a sample |
| 5 | No stale paths | A link and path check over code, tests, scripts and docs finds no reference to an old location |
| 6 | The server still boots and reaches Convex | Start-up log, live smoke script |
| 7 | Everything is recorded | The log sheet lists every step, every moved file, the commit, the checks and the result |
| 8 | Docs describe the new layout | `docs/ARCHITECTURE.md` section 9, `docs/README.md` and the root README updated |

## 6. Scope

**Included:** moves, renames and import edits inside `server/` and `client/`; the root `package.json`
with delegating commands; the layout docs.

**Not included:** any change to behaviour, URLs, API routes, the database or Convex functions; the
payments code (`payments.routes.js` keeps its logic and moves nowhere, M1 rewrites it); deleting dead
files and the large images (M0); the `temp-pano-api` decision (M0); renaming `client/` and `server/`
(D2); component rewrites or splitting the largest files (a later item, U1 or M4); new tests beyond the
safeguards above.

## 7. Decisions needed from you

My recommendation is first in each.

- **D1. How far to go.** *Level 2: reorganise inside the two apps, plus the root commands.* Level 1 would be only the documents and the loose root files (already mostly done or in M0). Level 3 adds renaming the top-level folders (D2).
- **D2. Top-level names.** *Keep `client/` and `server/`.* They are clear, and Vercel and Render are set up once. The alternative is `apps/web` and `apps/api` with npm workspaces: more conventional for a growing repository, but about 330 more renames, a different dependency layout (a risk I would rather not take next to the `vitest` and `better-auth` lockfile problem) and a contributor re-learn.
- **D3. When.** *After M0's first pull request and after `main` is brought up to date, and before payments (M1) and before you set up Render and Vercel.* The three contributors need a warning, because open branches that touch moved files will need a rebase; git follows renames, so it is usually painless. If you would rather do it right now on the current branch, that works too, with a bigger rebase later.
- **D4. Convex stays inside `server/`.** *Yes.* Moving it to the repository root changes where the Convex tools write their settings and how you start development.
- **D5. Server tests.** *Mirror the source folders under `server/tests/`* (as proposed). The alternative is a test file next to each source file; the client already does that, but the server has many route tests that cut across files.
- **D6. Payments.** *Leave `payments.routes.js` exactly as it is* and let M1 split it.
- **D7. Your two untracked client files** (`RoomFloorPlan.tsx`, `persistedStore.ts`): they stay untouched and untracked until you decide (also asked in M0).

**My calls, unless you object:** the file naming stays as it is (PascalCase components, camelCase helpers, `name.kind.js` on the server), apart from lower-casing the two `Amenities.*` files; the move scripts are not committed, the log sheet is the record; the server is done first (smaller, and the untyped side needs the load test), then the client.

## 8. Risks

1. **A broken import on the server shows up only at run time.** Mitigation: the load-every-file test, the full suite, a real start-up and the live smoke script after each step.
2. **A test that mocks a moved path silently stops mocking** and calls the real dev database. Mitigation: a check on every `vi.mock` path; running the suite with an unreachable database address; the three tests that already depend on the live database are listed as known.
3. **Huge diffs are hard to review.** Mitigation: moves only, one area per commit, `git diff -M --color-moved`, and the mechanical-only check results in the log sheet.
4. **Contributors' open branches conflict.** Mitigation: D3 timing, a heads-up before, and git's rename detection.
5. **Case-only renames** (`Amenities.*` to `amenities.*`) misbehave on case-insensitive file systems. Mitigation: two-step rename, tested on a clean clone.
6. **Editor and tool settings** that mention paths (`tsconfig`, Vite, ESLint, `components.json`, `vitest.config.js`) must still match. Mitigation: they are checked by the build and the test runs, and listed in the log sheet.
7. **Overlap with M0.** M0 deletes some of the same files (dead SQL, stray scripts). Mitigation: D3 order.

## 9. Size and order of work

Medium: about two working sessions plus the regression.

0. **Done.** Documentation moved under `docs/` (commit `f4552c5`).
1. Safeguards: the route inventory script and its "before" list (done), the load-every-file test, the mechanical-only check.
2. Server, in four commits: sign-in setup into `src/auth`; email and integrations; `utils` emptied and `loadEnv` moved; tests mirrored.
3. Client, in four commits: pages into `auth/` and `student/`; components grouped; `lib` split into `api/`, `hooks/`, `lib/`; `data/` removed.
4. Root commands and the layout documents.
5. Full regression, the "after" half of the report, and the log sheet closed.

Each step is logged and checked before the next begins. Nothing is pushed.
