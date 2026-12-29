> V33: use LAUNCH-V33.md for the public launch candidate. This is the retained historical/alternative guide.

# Credence V30.1 · Hosted pilot

The Render blueprint is separate from the self-hosted Docker Compose route.
Use the extracted project root, with render.yaml next to Dockerfile. Do not
upload an installed working folder or .env. Local use remains unchanged.

1. Use a separate Supabase staging database. In its SQL editor run the
   following once as the schema owner. Use the same role for the app.
   Do not set any admin or assessor ID until you verify the account.

       CREATE SCHEMA IF NOT EXISTS credence_v10;
       REVOKE ALL ON SCHEMA credence_v10 FROM PUBLIC, anon, authenticated;

2. Create a private GitHub repository. Upload the freshly extracted files and
   folders at its root. Keep DATABASE_URL, .env and beta.env out of GitHub.
   No personal data or secrets belong in this repository.
3. From Render create a Blueprint using that repository. Confirm Free pricing
   and closed signup before applying. Enter only in Render's environment form
   the staging DATABASE_URL (PostgreSQL connection string) and web client
   GOOGLE_CLIENT_ID (not a client secret). This step creates a public URL.
   No custom domain, Caddy or local Docker install is needed for this route.
4. Register the exact generated https://...onrender.com origin with your
   Google web client under Authorised JavaScript origins. Keep localhost too.
   The app reads RENDER_EXTERNAL_URL automatically. For a different host set
   PUBLIC_ORIGIN explicitly. Check /api/health for ok=true and version V30.1.
5. While signup is closed, check the homepage and confirm registration is
   unavailable. To invite yourself, set CREDENCE_BETA_EMAILS in Render to your
   Google email, change CREDENCE_SIGNUPS to google_beta and redeploy. Keep
   the Blueprint value in sync if applying it again. Only allowlisted verified
   Google accounts can register. This does not email anyone. Existing accounts
   can still sign in. The homepage is public. The signup gate is not a site
   password.
6. Create your account. In Settings verify your own account ID, then set
   CREDENCE_ADMIN_IDS in Render to that number and redeploy. Do not assume ID 1.
   Try a second invited account and confirm it cannot see Admin. Use test
   projects and messages only. Verify saved records survive a restart.
7. To pause registration set CREDENCE_SIGNUPS to closed. Suspend the web
   service to remove public access. Do not delete the database for rollback.

This pilot uses one threaded server. Rate limits may be shared behind the
provider's proxy. Never enable CREDENCE_PROXY=caddy on Render. No local
Ollama model is bundled. Interviews still work with offline prompts. Test
email delivery separately before enabling password signup. No load or
security certification is implied. Review privacy and retention before
collecting real applicant data. Free instances may sleep between visits.
