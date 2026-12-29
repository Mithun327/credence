> V33: use LAUNCH-V33.md for the public launch candidate. This is the retained historical/alternative guide.

# Credence V30 private beta

The default Windows install runs locally. Use this separate setup for a small
single-server pilot. The app still uses Python's threaded development HTTP
server, in-memory rate limits and a single event process. Keep the app port
private behind the bundled proxy. This release has no public load or security
certification. Use a maintained production application server and shared rate
limiting and event infrastructure before a broad rollout.

## Prepare an isolated host
1. Back up the database and verify a restore first. Use a separate staging
   PostgreSQL project for a first trial. The existing Supabase setup needs the
   credence_v10 schema, anon and authenticated roles and the existing schema
   owner's access. Rotate any previously exposed passwords.
2. Use a dedicated Linux host with Docker and Compose supporting raw env files
   (Compose 2.30+). Point a DNS name you control to it. Allow TCP 80 and 443.
   Do not expose port 8000. Keep system administration access restricted.
3. Put only SITE_DOMAIN=your.actual.domain in the deployment folder's .env.
   Compose supplies the corresponding HTTPS origin and private proxy settings.
   Do not copy local .env into this folder. Create a separate beta.env from
   .env.example. Restrict both files to the operator. Use plain KEY=value
   lines without quotes or inline comments. Preserve URL encoding in DATABASE_URL.
   Keep both files out of version control and backups intended for sharing.
4. Use CREDENCE_DB_MODE=postgres and set DATABASE_URL. Use existing trusted
   numeric IDs only for CREDENCE_ADMIN_IDS and CREDENCE_ASSESSOR_IDS.
   An empty list grants nobody that privilege. Keep the local model setting
   empty here. Container loopback does not reach a model on your host.
5. Set CREDENCE_SIGNUPS=closed initially. Existing accounts can still log in.
   For new invited accounts, configure GOOGLE_CLIENT_ID, register the exact
   HTTPS JavaScript origin with Google, then use CREDENCE_SIGNUPS=google_beta
   and CREDENCE_BETA_EMAILS with comma-separated invited email addresses.
   Only verified Google identities with matching emails can create accounts.
   An invitation does not send mail. Changing the list does not revoke existing
   access. Suspend a member in Admin to revoke access. Use closed to pause signup.
   For open signup, set REQUIRE_EMAIL_VERIFICATION=true and configure and test
   SMTP first. Verification gates participation. Email recovery needs SMTP.
   Use only test data and trusted accounts for the pilot.

## Start and verify
Run the following in the deployment folder after reviewing the settings.
The config check validates structure only. The app startup checks settings
and connects to the database. The stack can modify the configured database.
Starting the proxy makes the site public and can request a TLS certificate.

    docker compose config --quiet
    docker compose build app
    docker compose run --rm --no-deps app python backend/release.py
    docker compose up -d
    docker compose ps
    docker compose logs --tail=60 app

Check HTTPS /api/health for ok=true and version V30. Check that HTTP redirects
to HTTPS, existing accounts work, uninvited signup fails, invited signup works
in both roles, and a normal account cannot access Admin. Test a private message,
recovery and a submission using pilot accounts. Confirm the proxy overwrites
X-Real-IP. Do not enable proxy trust on a directly reachable app.
Check Google JavaScript origins and SMTP on the real host. Never post secrets
or full logs. Review privacy, consent, abuse reporting, backups and deletion
procedures before accepting personal data.

## Operate and roll back
After editing beta.env recreate the app with docker compose up -d --force-recreate app.
Recheck health and login. Monitor memory, database connections, errors, mail and
disk use. Stop with docker compose down. Keep the TLS volumes. For rollback use
the previous reviewed build and matching configuration. V29 lacks the signup
gate. Keep it off the public network. Restore a database snapshot only after
reconciling writes since the backup.
