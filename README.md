# HireTrack 5.0 · Private beta

Track a job search from the first career-page scan to a confirmed application, recruiter reply and interview. Choose the résumé and review each submission. Discovery never applies on your behalf.

[Installation](#run-locally) · [User guide](JOB_SEARCH.md) · [Plans](#40-private-beta) · [Hosting](#deployment) · [Chrome helper](Assistant/README.md) · [Performance](JOB_SEARCH.md#measure-performance)

## The 5.0 workspace

Start on **Home** after signing in. Deploy the frontend and backend from the same revision. This release adds the authenticated /workspace API. No new API keys or services are required.

1. **Today** combines upcoming tasks, overdue application follow-ups, referral and interview counts, and top job matches. Percentages show skill coverage. They do not predict an offer.
2. **Companies** groups existing applications, contacts, current job matches and activities by normalized company name. Use **+ Company** to save a careers URL and research. Expand a company and choose **Add to watchlist**, review the URL in Jobs and save preferences before scanning. Removing research preserves related records.
3. **Contact research** highlights unverified recruiting inboxes from matched listings. Review the original posting before adding a contact. Company aliases can produce separate groups. Email-only contacts remain in Outreach.
4. **Outreach** separates Contacts, Compose, Delivery and Reports. Select contacts, open Compose and choose a PDF. Optionally include saved company facts in Gemini drafts. Check the recipient, sender and message before approving delivery. Pausing is under Delivery.
5. **Agenda** lets you add, update and delete interviews, referral requests and follow-ups in local time. Link an existing application from the same company. Update referral outcomes or round notes manually. Application reminders come from Applications. Scheduling an item does not send mail, change application status or create calendar invites.


## Using the deployed app

1. In **Outreach → Résumés**, upload your PDF.
2. In **Jobs → Watchlist & application profile**, import companies, set your filters, choose a résumé and save.
3. Choose **Scan next boards**. Review each listing, employer, graduation year and closing date.
4. Choose **Save to board** to shortlist. Use **Apply by email** only for a verified application address, or open the employer listing. Confirm successful website submissions before marking them applied.
5. Update **Applications** and **Board**. Review **Stats** for pipeline progress and **Outreach analytics** for email replies.

Scheduled scans discover jobs without submitting applications. Approved outreach can send in the background. [Read the sending modes](JOB_SEARCH.md#send-a-campaign) before enabling delivery.

## Feature map

| Area | What you can do |
| --- | --- |
| Jobs | Import XLSX, CSV, TSV or pasted lists, including Notion exports. Search Greenhouse, Lever, Ashby and compatible public job pages. Review fresher signals, skill coverage, résumé suggestions and Gemini answers. |
| Outreach | Connect Gmail, manage contacts, discover recruiting inboxes, compare job fit, save templates, draft campaigns, test a PDF, schedule delivery, track replies and export filtered data. |
| Board and Applications | Search, filter, sort, edit and move applications, record activity and follow-up dates. |
| Stats | Inspect current stages, response indicators and the funnel. |
| Chrome helper | Fill supported fields from a separate local profile and attempt simple form submission on request. |

## Run locally

Use Node 24 and Docker Desktop for a local database. Clone the repository and run these PowerShell commands for a **fresh installation**.

```powershell
git clone https://github.com/abdulHannan22/HireTrack.git
Set-Location HireTrack
if (!(Test-Path Backend/.env)) { Copy-Item Backend/.env.example Backend/.env }
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Set JWT_SECRET in Backend/.env to the generated value for a new installation. Keep existing secrets and databases when upgrading. Leave OUTREACH_ENABLED=false while testing. Set VITE_API_URL=http://localhost:3001 in Frontend/.env for the default local API. Keep credentials out of Git.

```powershell
node start-local.cjs --init --no-worker
```

Use --init only when intentionally creating fresh local storage. For subsequent launches, see [Start the local stack](#start-the-local-stack). For hosted use, see [Scheduled delivery](#scheduled-delivery-on-render-without-redis). For quality checks see [Measure performance](JOB_SEARCH.md#measure-performance).

Open http://localhost:5173/register and create a local account. Check http://localhost:3001/health for a successful database connection. Try creating and moving a sample application before connecting any external service. If registration is closed, remove HIRETRACK_SIGNUPS=closed in your local backend environment and restart.

## Architecture

| Component | Responsibility |
| --- | --- |
| [Frontend](Frontend/src) | React 18, Router, Vite and Tailwind render the dashboard. Axios handles API requests, hello-pangea handles drag and drop, Recharts renders metrics and PDF.js reads PDF text. |
| [Backend](Backend) | Node, Express 5, Mongoose and MongoDB manage accounts, applications, discovery and delivery. bcrypt and JWT support login. Zod validates outreach inputs. |
| [Job search](Backend/outreach/jobs.js) | Normalizes public openings, rotates sources and filters by skills, location and experience signals. |
| [Delivery](Backend/outreach/worker.js) | Gmail API and Nodemailer handle sending. Use hosted checks or a BullMQ worker with Redis. |
| [Plans](Backend/plans.js) | MongoDB counters enforce daily usage across manual and automatic scans. |
| [Assistant](Assistant) | Optional browser extension with a separate candidate profile. |

## 4.0 private beta

Open **Plans** to see your account ID, remaining allowances and upgrade requests. Requests are reviewed manually. No checkout, price, paid subscription or new infrastructure is configured.

| Daily allowance | Free | Pro | Premium |
|---|---:|---:|---:|
| Job search batches | 4 | 16 | 48 |
| AI units when enabled | 2 | 10 | 25 |

A job scan rotates through up to 12 sources. Scheduled and manual scans share a counter. These are ceilings, not guaranteed scan frequencies. Saved lists survive downgrades. One AI unit is reserved per attempted contact draft, job fit comparison or application answer. Retries can make multiple provider calls. Usage resets at midnight India time. Changing plans keeps today's usage. Email limits are independent.

### Owner setup

1. Test against a separate database with no live mailbox connected. Sign in to your own existing account. Copy its MongoDB users collection _id as 24 lowercase hex digits. Verify the account yourself because registration email addresses are unverified.
2. Set `HIRETRACK_OWNER_ID` on the backend and any separate worker. Never expose server secrets in Vite. The owner gets Premium. Without this value nobody can approve upgrades and all unassigned accounts get Free.
3. Leave `HIRETRACK_SHARED_AI=false`. Only the owner can use configured Gemini credentials. For zero provider calls remove the Gemini key from the environment. Quotas do not cap external costs. Keep provider billing disabled and monitor hosting, database and scheduler allowances.
4. Set `HIRETRACK_SIGNUPS=closed` to stop new registrations. Unset means open. Existing accounts can still sign in. This switch does not restrict existing users. Keep the beta small until email verification, recovery and abuse controls are in place.
5. Deploy matching backend and frontend versions. In a separate browser session, have a member request Pro. Check **Plans → Manage access** as owner, verify their account ID in the database if necessary, then choose **Set Pro** or **Decline**. The member can refresh Plans to confirm. Use **Set Free** to revoke access. Grants persist until changed.
6. To roll back, restore both previous deployments. No existing data needs to be removed. Older versions do not enforce these quotas.


## Deployment

| Setting | Render web service | Vercel project |
| --- | --- | --- |
| Branch | main | main |
| Root | Backend | Frontend |
| Build | npm ci | npm run build |
| Runtime or output | node index.js | dist |
| Check | GET /health and authenticated GET /account | Sign in, open Plans and reload /jobs |

Use the existing Atlas database URI including the intended database name. Set CLIENT_URL to the exact frontend origin. Set VITE_API_URL to the HTTPS API origin before the frontend build. Never put private keys in VITE variables. For an upgrade, keep the original JWT and encryption secrets. Add the owner settings above before relying on administrative features. Without HIRETRACK_OWNER_ID, the owner also receives Free limits and shared AI defaults off.

## Start the local stack

Use Node 24, Docker Desktop and the repository root. Keep existing Backend/.env credentials, port mappings and database names. For the isolated local setup MongoDB listens on 127.0.0.1 port 27018 and Redis on port 6380. Confirm LOCAL_TEST_MODE=false for scheduled outreach.

~~~powershell
node start-local.cjs --no-worker
~~~

This starts MongoDB, the API and the UI without the separate Redis worker. Set OUTREACH_ENABLED=false to disable scheduled checks and the API background loop. Preview emails remain real sends. The launcher installs missing dependencies and reuses the existing named Docker containers. Check http://localhost:3001/health and http://localhost:5173/outreach. Review the queue. Stop with Ctrl+C and use the following command to start the full stack including Redis and the delivery worker. Ensure OUTREACH_ENABLED=true first. Previously approved mail may send.

~~~powershell
node start-local.cjs
~~~

The launcher leaves data containers running when the app stops. For a fresh setup copy Backend/.env.example to Backend/.env, fill in the secrets, install dependencies and use docker compose up -d --wait for the two database services before starting the app. Do not run Compose over existing containers managed outside Compose. The launcher also accepts --init to create missing local volumes only when intentionally starting fresh. Never point two running databases at one data volume.

From Backend run npm run doctor for connection tests without starting a mail worker. ECONNREFUSED on port 27018 means the API could not reach the MongoDB listener. Check docker ps -a, docker port hiretrack-mongo and docker logs --tail 30 hiretrack-mongo. Keep the old volumes. For a different port match MONGO_URI to the published host port.

## Recruiter outreach

Open **Outreach** after signing in. The tracker still works without Google, Redis or Gemini. Connect Gmail to send. Scheduled campaigns require approved drafts and enabled delivery. Manual previews can send to your own inbox while paused.

### Manual startup and provider setup

Use Node 24 and MongoDB. Only the standalone worker requires Redis 7+ with a no-eviction policy. Run these commands from the repository root in separate terminals. For a new installation, copy Backend/.env.example to Backend/.env first. Preserve existing settings when upgrading. Use separate random values for JWT_SECRET and OUTREACH_KEY. Generate each with `openssl rand -base64 32`. Keep both private and share the same configuration between the API and worker.

~~~sh
cd Backend
npm ci
npm run dev
~~~

~~~sh
cd Frontend
npm ci
npm run dev
~~~

For Gmail, enable the Gmail API in a Google Cloud project and configure the consent screen and test users. Create a Web application OAuth client. Register the exact frontend URL http://localhost:5173/outreach and set GOOGLE_REDIRECT_URI to match. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET only on the server. The callback requires the original browser tab and a signed-in HireTrack session. Use HTTPS and the deployed frontend origin in production. Set CLIENT_URL on the API and VITE_API_URL on the frontend. Route /outreach to the SPA.

The app requests gmail.send and gmail.metadata. The latter is a restricted scope. Check [Google’s requirements](https://developers.google.com/workspace/gmail/api/auth/scopes) before publishing. Refresh tokens use AES-256-GCM with owner binding. Losing OUTREACH_KEY requires reconnecting. Disconnect removes the local grant. Revoke third-party access in Google Account settings to revoke at Google as well.

Optional Gemini drafting and job fit require GEMINI_API_KEY and a supported GEMINI_MODEL identifier. Depending on the action, Gemini receives candidate text, company and role, or job details, skills and a question. Review all claims before approval. CAREER_SOURCES is a JSON object of trusted company names and public HTTPS URLs. Include only pages you may fetch. Use final URLs since redirects and client-side rendering are unsupported. Treat all results as unverified.

### Running a campaign

1. Add individual recruiting addresses, scan configured sources or import a trusted CSV or XLSX file. Use up to 1,000 rows and 2 MiB. The first worksheet only needs an email header. Optional columns are company, name, role, location, source and note. A note appears verbatim in the message. Duplicates are skipped per account, including blocked contacts.
2. Upload a PDF up to 2 MiB with a unique label. PDFs are stored in MongoDB. Restrict database access, enable encryption at rest and use a private deployment for your own contacts. Remove unused files after sending.
3. Select contacts and enter a campaign name, target role, introduction and signature. An imported role overrides the default. Choose a default résumé and optionally a second for AI roles. Drafts can be edited and regenerated. Clear a reminder to disable it. Review every selected draft and recipient before approving. Only use relevant recruiting addresses and respect opt-outs.
4. Connect Gmail and approve reviewed drafts. Resume delivery when ready. The optional standalone worker processes the queue with the browser closed. Run it on an always-on host with REDIS_URL and OUTREACH_ENABLED=true, or use the scheduled Render workflow below. Never use production credentials in preview environments.

~~~sh
cd Backend
npm run worker
~~~

AI drafting has a shared 12-second budget with two simultaneous requests. Any unfinished introductions use your original pitch and are marked for review. Job fit and CLI diagnostics keep the longer timeout.

BullMQ schedules a sweep every five seconds. MongoDB holds approved messages and atomically reserves slots per HireTrack account. Delivery runs weekdays from 10 am through 3:59 pm IST with a default 30 minutes between sends (set OUTREACH_INTERVAL_SECONDS to 30–86400 and restart the worker to change future reservations) and a cap of ten including reminders. Delivery settings override those defaults per account. Optional scheduled approval uses browser local time and is an earliest send time. No scheduled date means immediate eligibility. Pause stops new sends and reply checks. Already claimed mail can finish. Daily source scans are independent and only add new contacts. Uncheck sources to stop scanning.

Sent means Gmail accepted a request. Thread metadata checks run for 28 days and again before a single optional follow-up after seven days. Any inbound thread activity, including bounces and automatic responses, suppresses reminders. Review Gmail to determine intent. Separate threads are not detected. Mark those replies manually, or choose Do not contact to suppress future sends. Assign a board stage manually. No automatic inbox-body classification occurs.

Enabled accounts refresh every 15 seconds when the tab is visible. If the worker pauses unexpectedly, check service logs, permissions and quota. Inspect Gmail Sent for uncertain messages. They never retry automatically. Restarting a worker does not clear queue state. A stale sending record becomes uncertain after ten minutes.

### Tests

Run npm test in Backend for unit tests. Set TEST_MONGO_URI to a disposable MongoDB instance for integration tests. They create and drop a randomly named database and stub Gmail. Run npm run build in Frontend. Before real campaigns, test with an address you control and check attachment, threading and pause behavior.

### Sending the same introduction without company details

Paste plain addresses into Add contacts (newlines, commas or semicolons), or upload a CSV or XLSX file with an email column. Under Compose campaign choose Core email, enter a subject, role, complete body and signature, then save the template to your account. Leave the greeting and sign-off out of the body. Select a résumé and up to 100 new contacts. Generate drafts, switch the stage filter to draft and check them before approval. Use a campaign search to avoid selecting unrelated drafts. Approval queues individually addressed messages under the existing daily cap. Core mode skips Gemini and employer-specific fields. For a personalized pitch with optional Gemini, select Personalized by role.


### Campaign operations

- Core email supports named templates. Personalized campaigns and job fit can read text from the first three pages of a local PDF. Review extracted text before sharing it with Gemini. Scanned pages require manual input. Upload the actual attachment separately.
- Edit and delete apply only to unsent new contacts and drafts. Editing clears stale drafts. MX lookup checks a domain, not ownership of a mailbox. Use only public or permissioned recruiting contacts.
- The preview button sends the saved draft and PDF immediately to the connected sender even while paused. It is separate from the campaign queue and rate-limited to once per minute. It never marks the draft approved.
- Campaign controls operate on the exact campaign name for the current account. Pausing preserves the queue. Cancel pending returns queued messages to draft and clears unsent reminders on sent rows. Already in-flight requests can finish.
- Bounce and auto-reply labels use headers within the tracked thread. They can be wrong and miss separate threads. Review Gmail and block opt-outs manually. No additional inbox scope is requested.
- Find openings reads a public Greenhouse board using its token. Early career filtering uses title keywords only. Check graduation requirements, location and stipend on the posting.
- Export filtered CSV includes personal contact data. Store it privately. Analytics group by campaign, company, résumé, source, day or location.

### Scheduled delivery on Render without Redis

Use this instead of running a separate worker against the same database. GitHub Actions calls the API at minutes 07 and 37 each hour. Runs may be delayed or skipped. Each check processes at most one eligible message per account and checks recent replies. Delivery windows, limits and campaign holds still apply.

1. Deploy Backend with Node 24, npm ci, node index.js and /health. Keep MONGO_URI, JWT_SECRET, CLIENT_URL, Google OAuth settings and the stable OUTREACH_KEY on Render. Use LOCAL_TEST_MODE=false. Configure CAREER_SOURCES for optional scans.
2. Pause accounts and review pending messages. Generate a separate random token with openssl rand -hex 32. Set OUTREACH_CRON_SECRET on Render and OUTREACH_ENABLED=true. This endpoint is disabled without both values. Stop any separate worker.
3. Check the fixed HTTPS hostname in .github/workflows/outreach.yml before configuring GitHub. Set the same OUTREACH_CRON_SECRET in repository Settings → Secrets and variables → Actions. This activates the schedule. Never add Gmail or database credentials to the workflow.
4. Run HireTrack outreach manually on main. HTTP 204 means the check completed, even if no messages were eligible. Verify the account status and test with your own address before approving more drafts. To stop scheduled checks set OUTREACH_ENABLED=false on Render and disable the workflow. Already claimed mail can finish.

### Send a reviewed batch immediately

Filter Contacts & messages to queued, select up to 50 and choose Send now. Review the recipient list before confirming. Keep the tab open. Each request sends one individual message. Stop batch halts subsequent requests and cannot recall mail already submitted. Manual sends ignore weekday, hour and interval settings but respect earliest send dates, account and campaign pauses, and the shared daily limit (default 10, configurable up to 100). Changing that limit affects scheduled sends and reminders too. Check Gmail Sent before retrying an interrupted batch.

## Job discovery and applications

Open Jobs. Enter public board identifiers, one per line, using the company slug in the employer URL. Examples are greenhouse:razorpaysoftwareprivatelimited, lever:weloglobal and ashby:notion. Save your keywords, locations, skills, résumé choices and introduction, then scan. Leave optional filters empty for wider coverage. Add up to 350 boards. Scans rotate through 12 per user, up to three users per scheduled check. Each successful scan stores at most 150 matching results per board. The latest 500 are displayed. Listings are displayed for up to 24 hours after the last successful sighting. Older records expire from storage after approximately 14 days. An unread counter covers the past 24 hours. Use the original listing to check location, closing date and eligibility. Keyword coverage is a heuristic.

The existing authenticated GitHub workflow also scans opted-in accounts. Configure OUTREACH_CRON_SECRET and OUTREACH_ENABLED as described above. Manual scans work without a scheduler. No automatic submission happens during scans. Daily alerts are in-app. Do not enable delivery until you have reviewed existing queues.

Use Apply by email only for employer-authorized inboxes. Confirm the address, PDF and final text. Gmail acceptance creates an applied board record and does not prove employer receipt. One address per account is protected against repeat outreach. For hosted applications see [Chrome helper](Assistant/README.md). Opening the employer page never marks an application submitted. Profile-based Gemini answers are optional and should be checked for accuracy.

Delivery settings now allow 1 to 100 daily reservations, default 10. Fast background processing is opt-in. The API checks every 15 seconds while awake and respects the per-account interval, pauses, working hours and daily budget. The existing scheduled worker handles replies and reminders and can resume work after sleep. Free hosting cannot guarantee exact timing. Send now still processes up to 50 sequential requests in an open tab. Existing approved mail remains eligible under your settings.

Reply signals use thread metadata and subjects only. Explicit opt-outs detected in subjects block the address. Review messages manually for body-only opt-outs or deadlines, then use Do not contact or set a follow-up in Applications. Subject classifications can be wrong. Interview signals can advance linked applied or screening entries. Outreach analytics supports comparison by week, reply signal and subject. The Jobs dashboard shows current stage totals.

### Import company and listing sources

In Jobs → Watchlist & application profile, choose a CSV, TSV or XLSX (first worksheet, 2 MiB maximum), or paste rows copied from a table. For a private Notion database, export CSV and import the extracted file. The import is a snapshot. Only add public, permitted career and listing URLs. A private Notion page link does not grant HireTrack workspace access.

Example:

```csv
Company Name,Career Link
Razorpay,https://job-boards.greenhouse.io/razorpaysoftwareprivatelimited
HireDoor,https://hiredoor.in/jobs/freshers
Rezifi,https://rezifi.com/careers
```

Check the preview, add to your watchlist, choose fresher filtering and minimum skills, then save preferences. The name-only shortcut recognizes a small built-in directory. Add a direct career link for unresolved names. Importing does not verify company ownership. The next scan starts at the first source. The existing scheduler rotates through up to 12 sources per check.

Public HTTPS sources are checked for JobPosting data, supported ATS links and a bounded sample of up to 12 same-site job detail links. JS-only pages, login walls and some custom boards need manual checks. Each scan may cover only part of a site. Matches require your selected skill count, role and location terms. Internship, fresher, seniority and graduation signals are estimates. Results need a refresh within 24 hours. Check location, eligibility and deadlines on the listing.

Scans never submit. Review the official posting before using the Gmail action or Chrome helper. HireDoor and Rezifi are also supported by the helper when a compatible application form is present. Third-party redirects may require manual submission. Keep the helper updated using chrome://extensions → Reload after pulling code.


## Maintainer

[Abdul Hannan Dheriwala](https://github.com/abdulHannan22)

