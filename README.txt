CREDENCE V33 — START-HERE.txt and LAUNCH-V33.md take precedence.
The material below documents earlier versions and retained features.

CREDENCE V32 • Start with V32.txt. V31.txt describes legacy assessments.
Read START-HERE.txt for Cloudflare and Railway. The notes below describe earlier releases.
V30.1 UPDATES
See BETA.md for Render deployment. V30 users can reuse their private local .env.
Local Windows update from V29
Copy your existing private .env into this extracted folder. Keep the previous
folder and a database backup. Stop the old server. In the extracted folder run
  py -m pip install -r requirements.txt
  py backend/release.py
  py backend/server.py
Open the same localhost URL you use for Google sign-in. Hard refresh once.
Local registration stays open by default. No new database changes from V29.
Navigation and search fields have pill-shaped ends in both themes.
See DEPLOY.md for the separate optional HTTPS beta setup. Installing this
ZIP does not publish anything.

V29 FEATURES
Back up your database and copy the private .env from V28 into this extracted
folder. No new keys are needed. Startup adds two indexes for searching users and
retrieving the latest member records. The first start can take longer on a
large database. IBM Plex Sans and Fraunces ship locally under the open font
licences in frontend/fonts. No font service or API token is needed.
Phone layouts use larger touch areas, safe-area padding and a home shortcut.
Bulk JSON responses support gzip. Private responses keep no-store. Follow START ON WINDOWS below.

The public page keeps its scrolling graphic. Inside the workspace scroll
effects are removed. Button and page transitions remain.

Recruiter > Submissions > Find talent
Filter visible builders by skills, location, organisation and score.
Save profiles privately or compare two or three builders. Listed skills
are self-reported. Shared strengths require the builder's opt-in.
Search returns at most 18 matches per request, in account ID order.
Show more continues from the last batch. Sparse filters may require several
batches. Selected profiles stay available when you change filters.
Other workspace lists still need paging and production load testing.

Open a sprint submission and choose Update hiring stage & feedback.
Optional follow-up dates appear under Follow-ups across your inbox.
Clear the date when finished. These are in-app dates without email alerts.
The latest 50 stage changes are visible only to the challenge owner.
Older decisions start with the last recorded stage. The builder sees
the current stage and feedback. Hiring decisions do not award points.

Home Feed opens on For you. Add comma-separated skills to your profile.
Ranking uses the posts already visible to your account, their age, your
follows, connections and shared profile details. Latest keeps date order.
After you publish, Latest opens so you can see the new post.
People recommendations use shared skills, organisation and location.
The feed and network hide blocked or unavailable accounts from suggestions.

EARLIER FEATURES
Scroll down before login to see the logo and project story move. Device
and browser reduced-motion preferences switch the story to a static layout.
Reputation > Credence Score shows up to 12 recent decisions recalculated
with today's rules. Private strengths use the existing 80/100 threshold.
Leaderboard compares positive scores worldwide within Credence, or among
members matching your latest self-reported city or company/college.
No scoring weights or database credentials changed. Copy your V26.1 .env
into this extracted folder, install requirements and restart the server.

ADAPTIVE PROJECT INTERVIEWS
Keep your working V28 folder and back up the database. See START ON WINDOWS
below. Copy your private .env into the V30.1 root. The server adds a private
challenges26 table on startup. Previous completed defences remain available.

Builder > Submissions > submit a public GitHub repository URL. Open Verification.
Import GitHub samples up to five files at one commit and up to 30 recent commits.
The first sampled file is used for questions. Attach source lets you select a
specific file manually. Only use code you may share. Remove secrets first.
Static signals include Python parsing, file paths, long lines and TODOs.
Shared libraries and starter code can match. No code is run. No automatic
score or plagiarism verdict is issued. Commit accounts do not establish identity.

Open interview > Start or resume. New attempts rotate opening topics for
each source fingerprint. The server keeps recent topic choices in memory.
Questions can recur after rotation, restart or across separate servers.
The second question is created only after the first answer is accepted.
Offline prompts use answer excerpts and topic matching. AI receives the
first question and a short excerpt of the answer for follow-ups. The timer
starts after generation. Existing V26 second questions stay unchanged.
 Two questions, 180 seconds each, checked on
the server. Closing keeps the clock running. Submitted answers persist. Reopen
after a timeout to restart. Replacing evidence requires a new interview.
Approved scores still require an authorised assessor. Recruiters who own the
sprint can inspect answers with evidence sharing enabled.

Optional local AI on the server
By default source-based questions work offline after attaching source.
To enable AI, run Ollama with a locally installed text model. Choose a local
model, disable cloud processing, set CREDENCE_OLLAMA_MODEL in .env to the
exact installed model name and restart Credence. When enabled, the path and up
to 3,200 source characters go to 127.0.0.1:11434/api/generate. Invalid output
or a timeout falls back to source prompts. Check the question label to confirm.
The model generates questions only. Reviewers assess the answers.

ADMIN DASHBOARD

1. Open Settings in V26 or V30.1 and read your own numeric account ID.
2. Back up your database and use your working .env in the V30.1 folder.
   Set CREDENCE_ADMIN_IDS to that ID. Keep any existing trusted IDs,
   separated by commas. Never grant a number that is not yet assigned.
3. Start the server using the Windows steps below. Sign in again.
4. Click your account photo > Admin dashboard, or open Settings.

The dashboard uses UTC calendar days including today. Current member counts
include suspended accounts. Charts compare surviving records with the previous
period. Deleted content no longer counts. Registration tracking and the
review decision log start at V24 installation. Earlier signups are unknown
and appear as blanks in the CSV. Dates before installation may still show
posts, submissions and other activity with known timestamps.
Export Excel creates a fresh report with current totals, period comparisons,
two charts and filterable daily activity. Date columns are wide enough to show
the full date. Export CSV saves the loaded daily totals. CSV cannot retain
column widths. Double-click the boundary between A and B in Excel to fit dates.
Neither export contains member names or email addresses.
Use Settings > Motion to reduce transitions across the app. The in-app review history shows the
last 50 decisions in the chosen range, including administrator and member
names. Manage reviews opens the existing verification and safety queue.
Refresh to see new activity. Admin access is independent of reviewer scoring.


V30.1 QUICK START
Follow START ON WINDOWS below. Install requirements again for Excel exports.
The server adds tables in the existing schema. Back up your database before
upgrading. Keep all private credentials out of the frontend and Git.

WHAT WORKS WITHOUT EXTRA SERVICES
- Ctrl+K searches loaded people, skills, companies, public projects, jobs,
  sprints and pages. Choose a result to view it.
- The bell includes the latest 80 network and recruitment events. Click an
  item to open it or mark the network list read. Interview updates are separate.
- Recruiter Settings > Create company publishes a page under My Network.
  Each recruiter manages one page. People listing the exact company name in
  their profile appear as self-reported affiliations, without employer checks.
- From a member profile, report abuse or block messages. This also hides
  their posts from Home Feed. Profiles and public comments remain visible.

OPTIONAL SETTINGS IN YOUR PRIVATE .env
Restart the server after changes. The example file does not configure the app.
1. Google sign-in
   Create a Web application OAuth client in Google Cloud. Add the exact
   JavaScript origin http://localhost:8000 and use that address in your browser.
   For production, add your exact HTTPS origin and set PUBLIC_ORIGIN to it.
   Set GOOGLE_CLIENT_ID to the Web client ID ending in .apps.googleusercontent.com.
   No client secret is needed. Configure Google consent and test users as needed.
   New Gmail or managed Workspace users choose a role via Get started or
   Recruit talent. Existing users sign in with a password once, then choose
   Settings > Link Google using a matching email. The Google option is hidden
   while unconfigured. A Google-only user can set a password using recovery.
2. Email
   Configure SMTP as described below. Registration automatically requests a
   verification code when configured. Test signup and reset delivery before
   enabling REQUIRE_EMAIL_VERIFICATION. Settings lets users resend codes.
3. Moderator access
   Sign in and check your own account ID under Settings. Set CREDENCE_ADMIN_IDS
   to trusted existing numeric IDs separated by commas. Never preassign an
   unregistered ID. Restart, then sign in again to see Settings > Review requests.
   Recruiters must verify email before requesting a badge. A different
   administrator must check company ownership independently and approve it.
   Changes reset approval. The badge is separate from assessment privileges.
   Reports are administrator-only. Dismiss or suspend after review. Restore
   access from the same queue. Historical posts are retained.

This build was tested locally with isolated data. External Google consent,
live email delivery and hosted Supabase are deployment-specific checks.


FORGOT YOUR PASSWORD?
Start the server as described below. Choose Sign in > Forgot password?
If SMTP is configured, request a code by email. Use the latest code.
To enable delivery for users, fill in SMTP_HOST, SMTP_PORT, SMTP_FROM,
SMTP_USER and SMTP_PASSWORD in your private .env, restart and test delivery.
REQUIRE_EMAIL_VERIFICATION may remain false when using email recovery.

If you operate this installation and have no email delivery, open a second
PowerShell window in the project folder and run

    py backend/recovery_code.py

Enter your account email. In the browser, choose Sign in > Forgot password?
> I have a code. Paste the code, enter your new password twice and sign in.
This also works from Account recovery in the homepage footer.
The command needs private database access. Never give database access to
end users. Treat the terminal code as a password and close that window
after use. Never share a screenshot. Codes expire after 20 minutes, work
only once and replace previous reset codes. A successful reset signs out
all sessions. It does not change your database credentials or delete posts.


CONNECTION RECOVERY
V30.1 checks PostgreSQL connections on checkout. If a database read fails
mid-request, the server retries once before sending headers. Pool timeouts
return 503 directly. A failed write is never automatically replayed by this
handler. Check for the original change before submitting again.
Open http://127.0.0.1:8000/api/health to check the version and database.
A successful response verifies a query at that moment. An occasional pool
warning about discarding a dead connection can still occur during recovery.
No changes to your existing database URL or schema name are required.

WHAT TO TRY
- Home Feed → Create post. Attach an existing public portfolio project. A
  snapshot of its title, description and link stays with that post.
- Use the arrow beside Like for Celebrate, Insightful or Support. Choose
  another to switch, or press your current reaction to remove it. Open
  Comment to reply or collapse a branch.
- My Profile → Edit profile. Position your cover photo and choose a public
  project to feature. Add a project in Projects first if needed.
- Builders can opt in to display verified skills. Each label is a rubric
  category rated at least 80/100 on eligible, assessor-approved work. It
  does not certify a programming language. Grades and review notes stay
  out of the profile. This does not change the Credence score.
- Messages → Open an accepted connection. Online indicates a live stream
  on the same server, including background tabs. It may lag after closing.
  Typing signals expire after 3.6 seconds and contain no draft text.
- Recruiter → Submissions → Pipeline view. Inspect a submission to update
  its stage. Choose Compare on two or three entries to view them together.
  Selections persist across filters. Clear resets the selection.
- Reactions and comments can refresh one discussion at a time. The app also
  groups records locally so page switches can reuse the current data.

START ON WINDOWS WITH YOUR EXISTING SUPABASE PROJECT

1. Stop the old server with Ctrl+C and extract this ZIP into a fresh folder.
   Keep your working V28 folder until you have signed in to V30.1.
2. Copy the private .env from your working project. Put it beside
   requirements.txt, at the top of this folder. Keep .env.example as a blank
   template. If a database password appeared in a screenshot, rotate it in
   Supabase first and update your local connection string. Keep it private.
3. Open PowerShell in the folder containing requirements.txt and run

       py -m pip install -r requirements.txt
       py backend/server.py

   Run the install command even if V28 works. V30.1 uses psycopg-pool to
   reuse PostgreSQL connections. Keep the terminal open.
4. Open http://127.0.0.1:8000 and sign in with your existing account.
   The server banner and sidebar should both show V30.1. If the browser still
   shows an older version, check the terminal banner and press Ctrl+F5.

The existing PostgreSQL schema is credence_v10. Startup adds message_reads alongside existing tables. The database role needs permission to
create objects and set the existing privacy controls. There is no database
reset or need to run migrate.py. You can run py backend/backup_cloud.py before
upgrading to make a private local copy of application data. That file contains
sensitive records and password hashes. Keep it off shared drives.

This guide assumes the usual PostgreSQL configuration. For a deliberate local
SQLite test installation, .env alone does not carry the data. With the OLD
server fully stopped, back up the old backend/credence.db and copy it into the
new backend folder before starting V30.1 in the same explicit SQLite mode.
Never copy a test database over a working database.

TRY DIRECT MESSAGES

1. Sign into two different accounts using a normal and a private browser
   window. Both members must be on the same Credence database.
2. Under Messages, choose New message and search for the other member.
   Click Connect. You can also connect through Network or their profile.
3. In the other window, open Messages > Requests and click Accept. Requests
   can also be handled in Network. Following alone does not enable messaging.
4. Send a text message. Press Enter to send or Shift+Enter for a new line.
   Each message can contain up to 4,000 characters. Sending appears at once.
   Sent means the server saved the message. Seen indicates the recipient
   opened the chat with the window focused and the latest message in view.
   The read marker covers messages through that point. It cannot tell whether
   someone understood the text. V17 did not collect historical read receipts.
   If a send fails, retry it in the current tab before reloading. Reusing the
   same retry button prevents duplicate sends. The queue is in memory only.
   With both accounts connected to this server, live events notify the browser
   of changes. Periodic checks and manual refresh remain available.
5. Reply in the other window. A conversation loads the latest 50 messages.
   Choose Earlier messages to read more. Use the three-dot menu to stop new
   messages by disconnecting or blocking. Neither removes existing history.
   Unblocking requires a fresh connection to chat again.

The app limits conversation access to the two participants. Messages are
stored as plain text in the private database and may be in backups. There is
no end-to-end encryption. Do not send passwords or sensitive information.
Previously saved drafts remain in Messages > Drafts. They never send
automatically. Unsent text in the composer stays in this tab while switching
chats and clears on sign-out or page reload. There are no push alerts.

NAVIGATION

The sidebar now has eight links. Choose Reputation for your score, Proof
Passport, achievements and leaderboard. On desktop, the split-panel icon
next to Feed toggles an icons-only sidebar and remembers this choice.
Feed, Network, Jobs and Messages are across the top, or at the bottom on
mobile. Jobs includes Saved Jobs. The bell opens notifications.
Click your avatar for My Profile, Settings, Help & Support and appearance.
Ctrl+K still finds all 20 destinations.

YOUR NETWORK

Home Feed is the first screen. Share an update or choose up to four photos.
Use Celebrate for an achievement headline, optional story and up to four
photos. Photo also supports a picture without a caption. All signed-in
members can see these posts in Latest and on the author's profile.
The Achievements filter shows self-reported successes. Posting never grants
verification or score points. Following and Saved remain available.
The visible feed listens for new posts. Refresh is also available. Click a member name to see their profile, follow them or browse
their projects. Search My Network by name, role, city, college or skill.
Use My Profile to edit a portrait, cover, headline, company or college,
location, portfolio, experience and education. Choose Photos for a gallery.
The signed-out page now animates the Credence mark across the hero.
Reduced motion settings show a still version. No new dependencies are needed.

Like updates immediately. If the server rejects the change the button
returns to its last saved state. Tap Comment to open the discussion below
a post. Use Reply to answer a member, or like an individual comment.
Switch between newest and oldest. Ctrl+Enter or Cmd+Enter submits the
focused comment. Comments and likes are visible to signed-in members.

Photos, posts and public profile fields are visible to every signed-in
member. Only upload material you are comfortable sharing. Saved posts are
private to the member who saved them. Authors can delete posts including
attached photos, comments, reactions and bookmarks. Earlier downloads
and backups are unaffected. Photos are compressed and stored in PostgreSQL
as JPEG data. Avoid large volumes on limited database storage. JPG, PNG,
and WebP inputs up to 15 MB per file are supported in modern browsers.

Market position is a comparison within Credence. It uses positive builder
scores from authorised project reviews. Equal scores share rank. A member
without a positive score is unranked. City and organisation comparisons
appear with at least two scored profiles with the same self-reported
field, ignoring case and surrounding spaces. This does not estimate
salary or hiring odds. Refresh fetches updated standings.

TRY AN INTERVIEW

Use separate browser sessions for your two accounts. Sign in as recruiter
in a regular window and as builder in a private window.

1. Recruiter opens My Sprints and publishes a sprint. Try one of the duration
   presets or type 1 to 720 whole hours. Check the estimated local deadline.
   The server sets the final deadline when the sprint is published.
2. Builder opens Explore Sprints, joins and submits a project from My Sprints.
   An existing submission to a recruiter-owned sprint also works.
3. Recruiter opens Submissions, clicks Inspect, then Schedule interview. Offer
   up to three distinct times within the next year. Choose a length between
   15 and 120 minutes from the menu. Supply an HTTPS video link or a venue.
   The candidate will see the invitation, message and location inside Credence.
4. Builder opens Interviews and clicks Respond. Confirm one time, decline,
   or ask for new times. The other participant can open Interviews and click
   Refresh to see changes immediately. A visible workspace also checks for
   updates about once a minute when a dialog is not open.
5. Both accounts can open Details on the confirmed meeting and choose Save
   to calendar. Import the downloaded .ics into your calendar. A new export
   does not remove an old calendar event. Update or remove it yourself if the
   meeting changes. There is no calendar sync, automatic video room or email
   invitation. All displayed dates use the device's time zone.

The calendar marks offered and confirmed dates. Click a day to filter, or
choose Upcoming, Unread, History or All. Opening the details marks an update
as read. The app keeps one current interview record per submission. New
proposals replace the previous record. History shows inactive records, not a
complete event log. Proposed slots do not reserve time. Confirmation checks
both people for overlapping confirmed interviews in Credence. Requesting new
times releases a confirmed time. A recruiter can cancel an upcoming interview
and propose replacements. Hiring stages and scores remain independent.

OTHER WORKSPACE FEATURES

- Overview shows the next active invitation or meeting, shortcuts and activity
  over 7 or 14 days. The activity chart counts workspace records only.
- Mobile includes shortcuts for Feed, Network, Jobs and Messages.
  More opens the full menu. On desktop, press Ctrl+K to search and Esc to
  dismiss dialogs. Use Settings to change the theme or reduce motion.
- My Sprints lets a recruiter view participants, change capacity between 1
  and 500, pause or resume enrollment, and extend or reopen deadlines within
  the next 30 days. Once someone joins, the brief is locked. Enrollment
  pauses do not prevent existing participants from submitting.
- Submissions supports candidate search plus sprint and hiring stage filters.
  Inspect shows project links, description, optional demo and documentation.
  A student can share additional attached source and written defence with
  the sprint owner or withdraw access in their submission details. Withdrawing
  access cannot revoke previously copied information. Authorised assessors
  retain separate evidence access. Only authorised reviews affect scores.
- Update hiring stage & feedback shares the stage and candidate feedback.
  Private notes stay with the recruiter. Setting Interview manually does
  not send an invitation. Use Schedule interview to send one.
- Independent projects can be submitted without a sprint. They have no
  recruiter owner and cannot receive interview invitations through this flow.

OPTIONAL VALIDATION

       py backend/smoke_test.py
       node tests/frontend-smoke.cjs
       node tests/interview-flow.cjs

The Node checks need Node.js 20 or newer for development only. Tests use
simulated documents, private temporary SQLite databases and simulated email.
They do not connect to your Supabase project or send external invitations.

This is a local beta. Browser animation quality, live Supabase performance,
PostgreSQL concurrency and production capacity need separate validation.
The workspace still loads broad record and directory lists. Plan pagination,
capacity testing, HTTPS hosting and a security review before public launch.
General job applications, group chats and chat attachments are outside this release.

LIVE UPDATE SCOPE
The local Python server sends change signals via Server-Sent Events.
Messages and feed content still use authenticated requests. Tabs connecting
to different Python server processes rely on periodic refreshes. Background
tabs catch up when you return. This is an in-app feature, without phone or
desktop push notifications. The database pool uses one to five connections
per server. Keep your existing session-mode PostgreSQL connection settings.
Test on your network before inviting real users. The local checks use SQLite
and a simulated DOM. They do not measure live Supabase or browser latency.
