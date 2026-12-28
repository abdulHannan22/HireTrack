# HireTrack job search and application guide

[Back to README](README.md) · [Apply](#apply-to-a-job) · [Outreach](#send-a-campaign) · [Performance](#measure-performance) · [Troubleshooting](#troubleshoot)

Use **Jobs** to find openings. Use **Outreach** for recruiter conversations. Saving a role, opening a listing and drafting a message do not submit anything.

## First search

1. Sign in. Under **Outreach → Résumés**, upload a PDF of up to 2 MiB per file. Use distinct labels such as Software and GenAI. You can search before uploading.
2. Open **Jobs → Watchlist & application profile**. For a small trial, use **Use HireDoor + Rezifi → Preview pasted list → Add to watchlist**. Alternatively import a file as described below.
3. Review the watchlist. For a clean source test, leave only the source you want to test. Save a copy of existing sources before removing any.
4. Enter your real experience, skills and name. Choose the default and optional AI PDFs. Select **Save preferences**. Adding sources only stages them until you save.
5. Choose **Scan next boards**. Look for the checked count, new matches, failures and last scan time. Check **New only** or search by title, company or city.
6. Open **Requirements & application answers**. Read the original posting before making a decision. Use **Save to board** for a wishlist entry or **Dismiss** to hide an unsuitable role.

### Import a company list

Upload the first worksheet of an XLSX file, a CSV or TSV, or paste table rows. Keep the import below 2 MiB and at most 1,000 data rows. For Notion, export the database as CSV and unzip it first. Reimport after changes. The import is a snapshot and merges sources. Remove obsolete entries manually.

```csv
Company Name,Career Link
Razorpay,https://job-boards.greenhouse.io/razorpaysoftwareprivatelimited
HireDoor,https://hiredoor.in/jobs/freshers
Rezifi,https://rezifi.com/careers
```

- Check **unique sources** and **need a link**. Two companies sharing a URL may produce one source. For unknown names supply an official careers URL. Never paste signed links or passwords.
- The watchlist supports up to 350 sources. Public board identifiers such as `ashby:notion`, `lever:weloglobal` and `greenhouse:razorpaysoftwareprivatelimited` also work.
- A scan rotates through 12 sources. A generic website scan can sample up to 12 linked detail pages. JavaScript-only sites, login walls and unsupported markup can require a manual search. Rezifi’s careers page lists roles at Rezifi.
- Scans keep up to 150 matches per source and display up to 500 recent records before filtering. The Jobs badge counts unread, visible openings found within the last 24 hours. A listing disappears from the feed after 24 hours without a refresh. Saved board entries remain separate.

### Suggested first-pass settings for a 2027 software graduate

| Field | Example |
| --- | --- |
| Job title keywords | software, developer, engineer, intern, graduate |
| Locations | India, Bengaluru, Bangalore, Ahmedabad, Vadodara, Pune, Hyderabad, Remote |
| Skills | JavaScript, TypeScript, React, Node.js, Express, MongoDB, SQL, Java, Python |
| Graduation year | 2027 |
| Minimum matching skills | 1 to start. Increase to 2 if results are broad. |
| Fresher and internship signals | On |
| Automatic scanning | On after the manual trial succeeds |

The skill percentage measures the share of your listed terms found in the title and description. Two hits among ten terms gives 20%. It does not predict hiring probability. Spelling variants can change the result. Early-career detection looks for junior signals and excludes some seniority and experience requirements. A missing graduation year can pass. Check mandatory experience, location restrictions, dates, stipend and degree requirements yourself.

For a first test with zero results, temporarily clear role, location and year, turn off the fresher filter, set minimum skills to zero, save and rescan. Restore your preferences afterward. Previously filtered-out jobs need a new scan.

## Apply to a job

| Situation | Action | Evidence to keep |
| --- | --- | --- |
| Employer asks for applications by email | Expand **Apply by email**. Verify the recipient on the employer site, edit the message and inspect the selected PDF. Tick the confirmation and choose **Apply now** once. | Gmail Sent entry and the applied board record. Gmail acceptance alone cannot establish employer receipt. |
| Employer requires a web form | Choose **Open listing / apply**, follow the official link and complete the form. Use the optional helper below on compatible pages. | Confirmation page or email. Only then choose **Mark applied**. |
| You want to ask about openings | Use a recruiter campaign in Outreach. | Track replies separately from applications. |

**Application answers.** Enter a question and choose **Draft answer**. Gemini receives the question, listing, pitch and skills. Review facts and edit before using the answer. The saved introduction is the fallback if generation fails. No question is answered on the employer site automatically by this step.

**Chrome helper.** Follow the [installation guide](Assistant/README.md). The extension keeps its own local profile and PDF, separate from the PDFs in HireTrack. Check the active employer, position and PDF. **Fill for review** can share field values with that website. **Fill & submit** attempts simple compatible forms only. Finish consent, embedded widgets, CAPTCHA and custom questions manually. Verify confirmation before retrying. The extension cannot confirm success or update your board for you.

**Tracking.** Use Applications to search, sort, edit details, log activity and set a follow-up. Drag cards on Board as stages change. Record assessment deadlines in notes or a follow-up date. If a reply signal advances a linked record, verify it against the Gmail thread.

## Send a campaign

1. Connect Gmail in **Outreach**. Check the sender shown. Keep delivery paused while preparing the first test.
2. Add a single contact, paste addresses, or import a CSV/XLSX with an `email` header. Optional fields include company, role, name, location, source and note. A note can appear in the email verbatim. Use **Check email domain** to check mail routing. It cannot validate a mailbox.
3. Select new contacts. Choose **Core email** for an address-only list. Enter the request and body without a greeting or closing. Save it for reuse. For personalized drafts enter the role, pitch and signature. Gemini drafting supports up to ten at once. Check which PDF was selected.
4. Choose **Draft for selected**, expand **Review**, edit and save. **Send preview to myself** sends a real message and PDF to your connected Gmail even while paused. It leaves the draft unapproved.
5. Select the reviewed drafts again. Set **Earliest send** in your browser’s local time if needed. Choose **Approve & queue**. Resume delivery when ready. Check the exact campaign name for a hold.
6. In **Campaign performance** pause, resume or cancel pending messages. Use **Return to draft** for an individual queued message and **Do not contact** for opt-outs. Already claimed mail can finish.

| Delivery mode | Timing | Browser requirement |
| --- | --- | --- |
| GitHub schedule | Checks at minutes 07 and 37 each hour. At most one eligible delivery per account per sweep. | Can close the tab. Check the workflow log. |
| Background setting | API checks every 15 seconds while awake. Respects the chosen interval, working hours and daily allowance. | Can close the tab. Hosting sleep can delay work. |
| Send now | Select queued recipients and confirm up to 50. Sends sequentially outside the normal hours and spacing if needed. Pauses, earliest dates and daily limits still apply. | Keep the tab open. Stop batch stops subsequent requests. |

Daily reservations default to ten and can be configured up to 100. This is a ceiling, not a guaranteed throughput. The weekday end hour is exclusive in IST. Reminders use the same allowance. Review uncertain deliveries in Gmail before retrying. Subject and thread metadata can miss replies or opt-outs in message bodies. Manually block those contacts.

The **Find openings** panel under Outreach searches one Greenhouse board. **Jobs** manages the multi-source watchlist. Scanning configured recruitment addresses under **Add contacts** is separate and may continue when delivery is paused.

## Measure performance

### Is the system working?

| Check | How to measure | What to look for |
| --- | --- | --- |
| API and MongoDB | Open [production health](https://hiretrack-backend-om78.onrender.com/health). | HTTP 200 and `{"database":true}`. This only tests database connectivity. |
| Scheduled checks | Open [Actions → HireTrack outreach](https://github.com/abdulHannan22/HireTrack/actions/workflows/outreach.yml), select a scheduled run and expand **Check approved outreach on Render**. | Look for `Outreach check returned HTTP 204`. A green run can also mean a missing secret skipped execution. A 204 alone does not prove an email was sent or a source matched. |
| Discovery | In Jobs record the last scan time, next source number, sources checked, failures and new matches. Compare after the next scheduled run. | The timestamp should advance when your account is scanned. A repeated scan can add zero because previous results already exist. |
| Page speed | In browser DevTools → Network, filter Fetch/XHR. Compare the first and next three loads of `/outreach/jobs`. Time `/outreach/jobs/scan` separately. | Record status, duration and transferred size. Separate a cold start from repeat loads. Never share authorization headers or raw network exports. |
| Mail | Compare queued, sent and uncertain counts with Gmail Sent. | Check the address, timestamp, résumé and thread. A preview tests Gmail but does not exercise queued delivery. |

**Avoid using Run workflow as a harmless diagnostic.** It can send eligible queued mail and reminders. Inspect an existing run first. Before a manual test, review active queues and pause delivery where necessary.

For 195 sources, a full first pass needs at least 17 checks. At two checks per hour allow roughly 8.5 hours, plus delays. The 90-second manual scan cooldown, scheduler delays, account rotation and failed sources can extend this. Saving preferences resets the cursor.

### Is the search helping?

Once a week, compare applications submitted in the same period. Allow the same response window for each group.

| Measure | Calculation |
| --- | --- |
| Source coverage | Successful source checks ÷ attempted checks |
| Match quality | Relevant openings ÷ openings manually reviewed |
| Recruiter reply rate | Replied contacts ÷ sent contacts in Outreach analytics |
| Interview conversion | Unique submitted applications reaching interview ÷ confirmed submissions |
| Offer conversion | Unique applications receiving offers ÷ confirmed submissions |

For example, 50 sent contacts and five replies give a 10% recruiter reply rate. Two interviews from 20 confirmed applications give a 10% interview conversion rate. Keep those denominators separate. If the denominator is zero, report no data.

**Stats** uses current application stages. Its response rate counts non-wishlist applications beyond Applied, including rejected and withdrawn records. Active interviews include screening and interview. The funnel is a snapshot. Use dated activity or a weekly log for historical conversions. **Outreach analytics** groups by campaign, company, location, résumé, subject, reply signal, draft source, day and week. Export filtered CSV privately. Compare one change at a time, such as the résumé or subject.

### Developer verification

From the repository root, run these PowerShell commands with Node 24 and a disposable local MongoDB instance. Check your actual local port first. Never use production credentials for these tests.

```powershell
Set-Location Backend
npm ci
$env:TEST_MONGO_URI = "mongodb://127.0.0.1:27018/hiretrack_test"
npm test
Remove-Item Env:TEST_MONGO_URI
Set-Location ../Frontend
npm ci
npm run build
Set-Location ..
```

Check passed, failed and skipped counts. Without TEST_MONGO_URI, database integration coverage can be skipped. Gmail is mocked. The frontend build checks packaging, not live browser behavior. Optional `npm run check:gemini` from Backend calls the provider and may consume quota.

## Troubleshoot

| Symptom | First check |
| --- | --- |
| Blank Jobs feed | Save the watchlist, scan, clear New only and search, then check filters and failed domains. |
| Site unavailable or timed out | Open the official page, check the URL and retry later. For an unsupported site use the employer form manually. |
| Schedule appears idle | Confirm automatic scanning is saved, the workflow is enabled on main, and the latest scheduled log contains HTTP 204. Check Render logs and the shared secret privately. |
| Queued with zero sent | Check sender, account and campaign pauses, earliest time, IST window, daily allowance, interval and last delivery check. |
| Send failed or uncertain | Inspect Gmail Sent before another attempt. Verify the grant, attachment and recipient. |
| Website application missing on Board | Verify the employer confirmation, then mark applied. Opening the page alone records a view. |
| Gemini unavailable | Use saved profile text or core mode, then check provider configuration separately. |
