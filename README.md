<!-- Improved README: adds emojis, links, and a quick-start guide -->
# 🎯 HireTrack

HireTrack is a modern job-application tracker that helps users organize, monitor, and optimize their job search. It combines a visual kanban pipeline, analytics, and secure authentication so your job hunt lives in one place.

[Explore the Frontend](Frontend/) • [Explore the Backend](Backend/) • [Open the App (dev)](Frontend/#readme)

---

## 🚀 Quick Start

1. Clone the repo:

```bash
git clone https://github.com/abdulHannan22/HireTrack.git
cd HireTrack
```

2. Start the backend (from `Backend`):

```bash
cd Backend
npm install
npm run dev
```

3. Start the frontend (from `Frontend`):

```bash
cd Frontend
npm install
npm run dev
```

Tips:
- Backend runs on `http://localhost:3001` by default.
- Frontend (Vite) runs on `http://localhost:5173` by default.

---

## 📚 Table of Contents

- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [API Endpoints](#-api-endpoints)
- [Development Notes](#-development-notes)
- [Author & Links](#-author--links)

---

## ✨ Features

- 🎯 **Job Application Management**: Create, view, update, and delete job postings with ease.
- 📝 **Applicant Tracking**: Monitor the status of each application through various stages (e.g., Applied, Interview, Offer, Rejected).
- 📊 **Interactive Dashboard**: Gain insights into your hiring pipeline with an intuitive dashboard.
- 🔐 **User Authentication & Authorization**: Secure user registration, login, and role-based access control.
- 📱 **Responsive Design**: Seamless experience across desktop and mobile devices.

---

## 🛠️ Tech Stack

- Frontend: React, Vite, Tailwind CSS, Recharts, Axios
- Backend: Node.js, Express, MongoDB (Mongoose), JWT
- Deploy: Vercel (frontend) + Render (backend)

---

## 📁 Project Structure (high level)

```text
HireTrack/
├── Frontend/            # React app (Vite + Tailwind)
├── Backend/             # Express API + Mongoose models
└── README.md
```

Quick links:

- Frontend entry: [Frontend/src/main.jsx](Frontend/src/main.jsx)
- Frontend routes: [Frontend/src/pages](Frontend/src/pages)
- Backend entry: [Backend/index.js](Backend/index.js)
- Backend routes: [Backend/routes](Backend/routes)

---

## 🔌 API Endpoints (core)

Authentication:

```
POST /auth/signup
POST /auth/signin
POST /auth/logout
GET  /auth/me
```

Applications:

```
GET    /applications
POST   /applications
PUT    /applications/:id
DELETE /applications/:id
```

See `Backend/routes` for implementation details.

---

## 🧭 Development Notes

- Create `.env` in `Backend` with the following:

```env
PORT=3001
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
CLIENT_URL=http://localhost:5173
```

- In `Frontend`, set `VITE_API_URL=http://localhost:3001` in a `.env` file for local dev.

- Use Postman or a similar tool to exercise API endpoints while developing.

---

## 🧪 Helpful Commands

- Start backend: `cd Backend && npm run dev`
- Start frontend: `cd Frontend && npm run dev`
- Run frontend lint: `cd Frontend && npm run lint`
- Run backend lint: `cd Backend && npm run lint`

---

## 👨‍💻 Author & Links

**Abdul Hannan Dheriwala**

- GitHub: https://github.com/abdulHannan22
- LinkedIn: https://www.linkedin.com/in/abdulhannan-dheriwala-205506274/

---

## 📄 License

This project is licensed under the MIT License.

## Recruiter outreach

Open **Outreach** after signing in. The tracker still works without Google, Redis or Gemini. Sending stays off until a worker is running, Gmail is connected, the user resumes delivery and specific drafts have been approved.

### Local setup

Use Node 22.12+ or Node 24, MongoDB and Redis 7+ with a no-eviction policy. Run these commands from the repository root in separate terminals. For a new installation, copy Backend/.env.example to Backend/.env first. Preserve existing settings when upgrading. Use separate random values for JWT_SECRET and OUTREACH_KEY. Generate each with `openssl rand -base64 32`. Keep both private and share the same configuration between the API and worker.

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

Optional Gemini drafting and job fit require GEMINI_API_KEY and a supported GEMINI_MODEL identifier. Only the supplied pitch, role and company or the pasted comparison text go to Gemini. Review all claims before approval. CAREER_SOURCES is a JSON object of trusted company names and public HTTPS URLs. Include only pages you may fetch. Use final URLs since redirects and client-side rendering are unsupported. Treat all results as unverified.

### Running a campaign

1. Add individual recruiting addresses, scan configured sources or import a trusted CSV or XLSX file. Use up to 1,000 rows and 2 MiB. The first worksheet only needs an email header. Optional columns are company, name, role, location, source and note. A note appears verbatim in the message. Duplicates are skipped per account, including blocked contacts.
2. Upload a PDF up to 2 MiB with a unique label. PDFs are stored in MongoDB. Restrict database access, enable encryption at rest and use a private deployment for your own contacts. Remove unused files after sending.
3. Select contacts and enter a campaign name, target role, introduction and signature. An imported role overrides the default. Choose a default résumé and optionally a second for AI roles. Drafts can be edited and regenerated. Clear a reminder to disable it. Review every selected draft and recipient before approving. Only use relevant recruiting addresses and respect opt-outs.
4. Connect Gmail and approve reviewed drafts. Resume delivery when ready. A worker processes the queue even with the browser closed. Run it separately on an always-on host with REDIS_URL and OUTREACH_ENABLED=true. Never use production credentials in preview environments.

~~~sh
cd Backend
npm run worker
~~~

AI drafting has a shared 12-second budget with two simultaneous requests. Any unfinished introductions use your original pitch and are marked for review. Job fit and CLI diagnostics keep the longer timeout.

BullMQ schedules a sweep every five seconds. MongoDB holds approved messages and atomically reserves slots per HireTrack account. Delivery runs weekdays from 10 am through 3:59 pm IST with a default 30 minutes between sends (set OUTREACH_INTERVAL_SECONDS to 30–86400 and restart the worker to change future reservations) and a cap of ten including reminders. Eligibility begins immediately after approval. Pause stops new sends and reply checks. Already claimed mail can finish. Daily source scans are independent and only add new contacts. Uncheck sources to stop scanning.

Sent means Gmail accepted a request. Thread metadata checks run for 28 days and again before a single optional follow-up after seven days. Any inbound thread activity, including bounces and automatic responses, suppresses reminders. Review Gmail to determine intent. Separate threads are not detected. Mark those replies manually, or choose Do not contact to suppress future sends. Assign a board stage manually. No automatic inbox-body classification occurs.

Refresh for updated counts. If the worker pauses unexpectedly, check service logs, permissions and quota. Inspect Gmail Sent for uncertain messages. They never retry automatically. Restarting a worker does not clear queue state. A stale sending record becomes uncertain after ten minutes.

### Tests

Run npm test in Backend for unit tests. Set TEST_MONGO_URI to a disposable MongoDB instance for integration tests. They create and drop a randomly named database and stub Gmail. Run npm run build in Frontend. Before real campaigns, test with an address you control and check attachment, threading and pause behavior.

### Sending the same introduction without company details

Paste plain addresses into Add contacts (newlines, commas or semicolons), or upload a CSV or XLSX file with an email column. Under Compose campaign choose Core email, enter a subject, role, complete body and signature, then save the template to your account. Leave the greeting and sign-off out of the body. Select a résumé and up to 100 new contacts. Generate drafts, switch the stage filter to draft and check them before approval. Use a campaign search to avoid selecting unrelated drafts. Approval queues individually addressed messages under the existing daily cap. Core mode skips Gemini and employer-specific fields. For a personalized pitch with optional Gemini, select Personalized by role.
