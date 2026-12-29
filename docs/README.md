# Documentation

Everything written about KayaCampus lives here, except the project's front door
([`README.md`](../README.md) at the repository root, which GitHub shows first) and the two
package notes in each app's own folder.

| Folder or file | What it is |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | How the system is built: request flow, authentication, data layer, authorization, storage, secrets, running it, known gaps |
| [`WORKFLOW.md`](WORKFLOW.md) | How we work: one module at a time, owner approval before building, regression, changelog, report |
| [`post-deployment-verification.md`](post-deployment-verification.md) | Checks that can only be done once the app is deployed on the real domain |
| [`api/`](api/) | API reference (`API_ENDPOINTS.md`) and the Postman testing guide (`TEST.md`) |
| [`changelog/`](changelog/) | `CHANGELOG.md`: what changed, newest first |
| [`plans/`](plans/) | One brief per module, written for the owner's approval before anything is built |
| [`reports/`](reports/) | The status and readiness report, and one analysis report per finished module |
| [`logs/`](logs/) | Log-type files kept as a record (test run output). Runtime server logs are not files: the server writes one JSON line per event to standard output, and the host's log viewer keeps them |
| [`archive/`](archive/) | Old documents kept for reference, no longer current |
| [`superpowers/`](superpowers/) | Earlier design specs and implementation plans from the build-up of the app (September to October 2026) |

Rules for this folder:

- New documents go here, in the folder that fits. Dated files use `YYYY-MM-DD-name.md`.
- A document that describes the system is updated in the same pull request as the code it describes.
- Nothing here may contain a secret, a password, a token or a personal email address.
