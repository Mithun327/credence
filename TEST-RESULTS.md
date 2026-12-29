# V33 validation

The following test suites passed in the build workspace on 24 December 2026,
using disposable local data. They do not connect to the user's database.

| Command | Coverage |
|---|---|
| python backend/smoke_test.py | Account security, simulated email verification and recovery, role gates, messaging, community, evidence, scores, hiring, interviews, sprint rules |
| python tests/queue32.py | V32 submission queue, validation, privacy, simulated worker leases/retries, score and payload clearance |
| python tests/launch33.py | Public execution gates, disabled attempt paths, no runnable payload queued, evidence-only sprint and recruiter review |
| node tests/frontend-smoke.cjs | Both role interfaces, navigation, theme and render smoke checks, assessment options and visible pause status |
| node tests/interview-flow.cjs | Two-account application/UI flow checks |
| node tests/edge.mjs | Legacy edge gateway contract tests |

Python compilation and JS syntax checks passed. Tests are smoke and
integration checks, not a comprehensive security audit. The frontend
tests simulate UI behavior; no full visual/browser compatibility test
was performed for this V33 change.

Not verified: Windows batch-launch execution on a Windows machine,
real Supabase PostgreSQL integration, Render Blueprint validation or live
deployment, Docker guest self-tests, actual Google OAuth, SMTP delivery,
performance under public load, hostile-code execution isolation, and
third-party credentials or payment functionality. Do not expose V32
Docker execution to public uploads.
