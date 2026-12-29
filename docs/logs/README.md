# Logs

Log-type files kept as a record. Right now that is `test-results.md`, the output of an old manual
API run (`server/tmp-api-test.js` writes it here).

The running server does not write log files: it prints one structured JSON line per event to
standard output, and the host's log viewer keeps them (see `docs/ARCHITECTURE.md`, "Start-up checks
and logging"). Do not commit runtime logs; put only deliberate records, such as a test run you want to
keep, in this folder.
