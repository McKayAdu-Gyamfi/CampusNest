# How we work: modules, regression, changelog

The project is close to production, so every change follows the same loop and the repository
stays clean. This file is the working agreement.

## 1. The module loop

Work is done one **module** at a time (an area of the product, listed in the status report).
A module is finished only when all of these have happened, in this order:

1. **Brief and owner approval** (section 2). The module's plan and requirements are written down and **the owner reviews and approves them before anything is built.**
2. **Build** on a branch named `feat/<module>` (or `fix/<module>`), in small commits.
3. **Module tests.** Unit and route tests for new code; a live check against the dev deployment for anything that touches Convex, payments or email.
4. **Full-app regression** (section 4). The whole app is tested, not only the module.
5. **Changelog.** Add an entry to `docs/changelog/CHANGELOG.md` under `[Unreleased]`.
6. **Analysis report** in `docs/reports/YYYY-MM-DD-<module>.md` (section 6).
7. **Pull request** to `main`. CI green, reviewed, then merged. Delete the branch.

The next module does not start until the previous one is merged, or its remaining failures are
written down in its report with an owner.

## 2. Brief and owner approval (gate before every module)

Nothing is built, installed, deployed or deleted for a module until the owner has read its
brief and said yes in chat. This applies to every module, including small ones and
repo-cleanup work.

**The brief** is a short page at `docs/plans/YYYY-MM-DD-<module>.md`, written for the owner, in
plain language. It contains:

1. **Goal**: what this module achieves and why it matters now.
2. **Requirements**: what must be true when it is done, as a numbered list the owner can accept or change one by one.
3. **Acceptance criteria**: how each requirement will be shown to work (test output, browser check, live check).
4. **Scope**: what is included and, just as important, what is explicitly left out (and where it goes instead).
5. **Approach**: the main steps and the choices made, with the alternatives considered when a choice matters.
6. **Impact**: areas of the app touched; any change to the Convex schema or functions, dependencies, environment variables, or data; anything that cannot be undone.
7. **Risks and unknowns**: what could go wrong and what is not yet known.
8. **Decisions needed**: questions only the owner can answer (policy, money, accounts, history rewrites).
9. **Size**: a rough estimate and the order of the steps.

**The gate:**

- The brief is presented to the owner and Claude stops. Approval means an explicit yes in chat; silence, or approval of a different module, is not approval.
- The owner may approve, change requirements, add their own items, or reject. Changes are written into the brief and shown again before work starts.
- The approved brief is the contract for the module. If the scope or approach needs to change during the build, work on the affected part stops, the change is written into the brief, and the owner approves it again.
- Actions that are hard to undo (rotating secrets, rewriting git history, deleting branches, deploying to production, touching live payment settings) need their own explicit yes, even inside an approved brief.
- Briefs are kept in `docs/plans/` as the record of what was agreed. They are committed with the module's pull request.

## 3. Definition of done (every module)

- [ ] Brief approved by the owner before the build started, and still matches what was built (changes re-approved).
- [ ] Acceptance criteria met and shown (test output, or a browser check described in the report).
- [ ] New logic has automated tests; bug fixes have a test that failed before the fix.
- [ ] `npm test` passes in `server` and `client`; `tsc -b`, `eslint` and the production build are clean for touched files (and the client lint count does not go up).
- [ ] `npm audit --omit=dev` has no new critical or high findings.
- [ ] No secrets, no `.env` files (only `.env.example`), no build output, no files over 1 MB.
- [ ] No dead code, commented-out blocks, stray debug logging or leftover TODOs without an issue.
- [ ] Docs match the code: README, `docs/ARCHITECTURE.md`, `.env.example`, API notes.
- [ ] Changelog entry and analysis report written.
- [ ] Anything that cannot be verified before deployment is on `docs/post-deployment-verification.md` (what to check, how, and what passing means) and linked from the report.

## 4. Full-app regression

Run at the end of every module. Automated part first, then the journeys.

**Automated:** server tests, client tests, `tsc -b`, `eslint`, `vite build`, `npm audit --omit=dev`, and the live API smoke script against the dev deployment.

**Journeys (browser, dev deployment, Paystack test mode):**

| # | Journey | Must show |
|---|---|---|
| 1 | Student: sign up, sign in, search with filters, open a hostel, view the tour, book and pay | Booking appears; receipt email and notification arrive |
| 2 | Manager: sign in, see the request, approve it; separately decline one | Student gets the right email and notification |
| 3 | Student enquiry, manager reply | Student gets the reply email and notification |
| 4 | Admin: approve a pending hostel (with and without a reason), suspend and reactivate a user, remove a review | Effects visible; audit log has each action |
| 5 | Forgot and reset password (student and manager); admin and suspended accounts | Link works once; no email for admin or suspended |
| 6 | Sessions: sign out; expired session; student opening `/manager/*` and `/admin/*` | Clean redirect to the right sign-in page; no "Unauthorized" screens |
| 7 | Phone-sized screen and install-to-home-screen | No horizontal scroll; install prompt works |

Record the result of each journey in the module's report. A failure is either fixed or listed as a known issue.

**What cannot be checked before deployment.** Some things only exist on the real hosts and domain
(cookies across the real addresses, the proxy chain, real email delivery, installing the app from the
real address). A module may finish with these still open, but each one is written down in
`docs/post-deployment-verification.md`. After deployment that list is worked through in one pass,
failures are fixed, and results are recorded there.

## 5. Repository rules

- `main` is protected: changes arrive by pull request only, with CI green. Never force-push shared branches without agreeing it first.
- **No secrets in git.** Real values live in `.env` files that are ignored; the repo holds only `.env.example` with empty values. A secret that was ever committed is treated as compromised and rotated.
- One root `.gitignore`. No build output, `node_modules`, logs, editor settings or OS files in git.
- No large binaries. Images and media over 1 MB go to storage or a CDN, not the repo.
- One package manager (npm) and one lockfile per package. No lockfiles at the root.
- Commit messages follow Conventional Commits (`feat(server): ...`, `fix(client): ...`, `chore:`, `docs:`, `test:`). One logical change per commit.
- Branches are short-lived; delete after merge. Merged or abandoned branches are removed from the remote.
- Dependency updates go in their own pull request with the audit result in the description.
- Changes to the Convex schema or functions are noted in the pull request and deployed to development first, production deliberately.
- Documentation changes ship in the same pull request as the code they describe.

## 6. Analysis report template

Each module report (`docs/reports/YYYY-MM-DD-<module>.md`) contains:

1. **Summary**: what changed, in a few sentences, and the verdict.
2. **Acceptance criteria**: each one from the approved brief, met or not, with evidence. Any change to the brief during the build is listed.
3. **Regression results**: the automated checks and the seven journeys.
4. **App analysis**: updated module status table, new risks, security and performance observations, repository health numbers (tests, lint, audit, repo size).
5. **Remaining work**: the backlog after this module, reprioritised.
6. **Decisions needed** from the owner.

## 7. Go-live gates

Before production traffic, all must be true:

- [ ] All secrets rotated; none in git history that is still valid.
- [ ] Payments: server-side price, webhook, refunds, live Paystack keys.
- [ ] CI required on `main`; audit clean of critical and high findings.
- [ ] Production deployment with its own secrets; `trust proxy`, cookies and CORS verified on the real domains.
- [ ] Real email delivery verified (sign-up, receipt, decision, reset).
- [ ] Error tracking, structured logs, health endpoint, uptime check and backups in place.
- [ ] Terms and Privacy pages published.
- [ ] Every item on `docs/post-deployment-verification.md` checked on the real environment and passing.
- [ ] Final full-app regression passed on the production-like environment.
