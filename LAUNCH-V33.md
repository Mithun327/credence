# Credence V33 — single-service launch runbook

V33 continues V32. The recommended first hosted release is a **public
homepage with invited test accounts**, not a wide-open recruitment service.
It serves the existing frontend and Python API from one HTTPS origin. This
avoids a second frontend host and a cross-origin cookie gateway.

## 1. Prepare a fresh staging database

- Create a separate Supabase PostgreSQL project (or a staging clone with a
  verified backup). Do not copy personal candidate data into a pilot.
- As the staging database owner, run in Supabase SQL Editor:

      CREATE SCHEMA IF NOT EXISTS credence_v10;
      REVOKE ALL ON SCHEMA credence_v10 FROM PUBLIC, anon, authenticated;

- Obtain the PostgreSQL session-pooler connection URL in your Supabase
  dashboard. Keep the password URL-encoded and private. Register the same
  user that owns the schema. The server initializes additive tables.
- Do not use a live database until you have tested this release against a
  staging copy. The provided local integration tests use disposable SQLite.

## 2. Publish source to your own private GitHub repository

Create a **private** repository named credence-beta (or another name).
Push the extracted files at the repository root, including Dockerfile,
render.yaml, backend/, frontend/, and requirements.txt. Never upload
.env, beta.env, databases, logs, installed dependencies, or secrets.
The included .gitignore excludes common private files. Verify the Git
diff before publishing a repository.

## 3. Deploy to Render

Use the existing render.yaml Blueprint, with one Docker web service.
Connect the repository in your own Render dashboard and review the plan
and any cost before applying. The template requests a free web service.
Provider pricing, limits and eligibility can change. No credit card or
paid upgrade is required by the Credence code; do not proceed with a paid
resource unless you approve its cost.

Required service settings:

- CREDENCE_ENV=production
- CREDENCE_DB_MODE=postgres
- DATABASE_URL=(your staging PostgreSQL connection string; private)
- CREDENCE_SIGNUPS=closed
- GOOGLE_CLIENT_ID=(your Google Web OAuth client ID; can be empty at first)
- CREDENCE_LAB_ENABLED=false (the production policy enforces this)

Render supplies RENDER_EXTERNAL_URL; the backend uses that HTTPS origin.
If hosting elsewhere set PUBLIC_ORIGIN to the exact HTTPS origin (no
trailing slash), and configure its TLS reverse proxy. Do not enable
CREDENCE_PROXY=caddy on Render. Use one replica for this pilot.

Health check: /api/health. A successful hosted response includes ok=true,
version=V33, runnable_assessments=false. Do not treat a URL as a verified
release until these checks pass.

## 4. Test account access

The homepage is publicly accessible once the host is live.
Registration starts closed; existing valid accounts may sign in.

For an invited pilot, configure a Google web OAuth client in your Google
Cloud project. Add the exact deployed HTTPS origin as an authorized
JavaScript origin. Set GOOGLE_CLIENT_ID, CREDENCE_BETA_EMAILS to the
allowlisted Google addresses and CREDENCE_SIGNUPS=google_beta on Render.
After test accounts are created, switch signup back to closed. Never paste
Google credentials or database passwords in chat.

For ordinary password registration, open signup requires SMTP and
REQUIRE_EMAIL_VERIFICATION=true. Configure and verify sending and recovery
before setting CREDENCE_SIGNUPS=open. Gate recruitment moderation and admin
permissions with known, verified account IDs. Do not assume your ID is 1.

## 5. Verify the hosted pilot

- Open the generated .onrender.com link in a private browser.
- Check health, sign-in/registration gate and both account roles.
- Publish an evidence-review sprint, join as a test builder, submit and
  review. Test interviews, messages, notifications, permission failures
  and both themes.
- Confirm the data survives a restart and that public runnable assessments
  are not offered. Do not paste hosted logs containing personal data.
- Confirm storage retention, account deletion/dispute policies, abuse
  monitoring and backup restoration before accepting real candidate data.

## 6. Known launch boundaries

- No public code runner: V32's Docker worker is for trusted local examples,
  NOT a sufficient isolation boundary for arbitrary internet-supplied code.
  Public creation, joining, submissions and retries for runnable sprints
  are refused instead of claiming an assessment was performed.
- Manual evidence review, limited static HTML/numerical checks, repository
  evidence and written defense continue working. Static checks do not
  prove the behavior of a deployed website. Defense prompts without a
  configured model are local deterministic prompts, not AI evaluations.
- The existing Python HTTP server is a single-process pilot service, with
  in-memory rate limits and event state. A wide public launch needs a
  maintained production server, abuse/traffic controls, privacy review,
  dedicated isolated execution infrastructure and more testing.
- No payments or automated hiring decisions are enabled by this release.
- No hosting account, private database connection, SMTP credentials, or
  OAuth client was supplied for this build; no hosted test or deployment
  has been performed.

Rollback by stopping the service or deploying the previous reviewed
compatible build. Do not delete or roll back the database without a tested
backup and a plan for writes since the backup. Existing data is preserved
by the additive schema, not by the new ZIP itself: this package contains
source only, never any user's live database.
