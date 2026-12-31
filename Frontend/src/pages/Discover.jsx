import { useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import ImportSources from "./ImportSources";
import api from "../api/axios";
import "./outreach.css";
const base = "/outreach/jobs";
const defaults = {
  boards: [
    "greenhouse:razorpaysoftwareprivatelimited",
    "lever:weloglobal",
    "ashby:notion",
  ],
  roles: "engineer, developer, intern, data, software",
  places:
    "India, Bengaluru, Bangalore, Pune, Hyderabad, Gujarat, Ahmedabad, Vadodara, Mumbai, Gurgaon, Gurugram, Chennai, Noida, Remote",
  skills: "",
  year: "",
  signature: "",
  pitch: "",
  core: "",
  ai: "",
  early: true,
  automatic: true,
};
function Setup({ p, files, run }) {
  const source = useLocation().state?.source;
  const [boards, edit] = useState(() =>
    [...new Set([...(p || defaults).boards, ...(source ? [source] : [])])].join(
      "\n",
    ),
  );
  function add(rows) {
    const prev = boards.split(/\s+/).filter(Boolean);
    const unique = [...new Set([...prev, ...rows])];
    if (unique.length > 350) return "Too many sources. Reduce the list to 350.";
    edit(unique.join("\n"));
    return (
      unique.length +
      " sources ready. Save preferences below to start scanning."
    );
  }
  return (
    <details open={!p || !!source}>
      <summary>Watchlist & application profile</summary>
      {source && (
        <p>
          Review the careers URL below, then save preferences to include it in
          your scans.
        </p>
      )}
      <ImportSources onAdd={add} />
      <form
        key={JSON.stringify(p)}
        onSubmit={(e) => {
          e.preventDefault();
          const v = Object.fromEntries(new FormData(e.currentTarget));
          run("/settings", {
            ...v,
            boards: v.boards.split(/\s+/).filter(Boolean),
            early: !!v.early,
            automatic: !!v.automatic,
          });
        }}
      >
        <label>
          Job boards · up to 350, one per line
          <textarea
            name="boards"
            rows={5}
            value={boards}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <p>
          Use a public HTTPS listing URL, greenhouse:token, lever:company or
          ashby:company from the employer’s public board URL. Each scan rotates
          through 12 boards. Listings are capped at 150 matches per board and
          500 displayed. Verify eligibility and closing dates on the original
          page.
        </p>
        <div className="panels">
          {Object.entries({
            roles: "Job title keywords",
            places: "Locations",
            skills: "Your skills",
            year: "Graduation year",
            signature: "Your name",
          }).map(([name, label]) => (
            <label key={name}>
              {label}
              <input
                name={name}
                maxLength={name === "skills" ? 1000 : 200}
                defaultValue={(p || defaults)[name]}
                placeholder={
                  name === "year"
                    ? "Optional"
                    : name === "signature"
                      ? "Full name"
                      : "Comma separated"
                }
              />
            </label>
          ))}
        </div>
        <p>
          Leave filters blank to include all. Only explicit graduation
          references are considered for the year filter. Eligibility is
          estimated. Verify the original listing.
        </p>
        <label>
          Verified experience and education
          <textarea
            name="pitch"
            rows={5}
            maxLength={1500}
            defaultValue={p?.pitch}
          />
        </label>
        <div className="panels">
          {["core", "ai"].map((k) => (
            <label key={k}>
              {k === "core" ? "Default" : "AI roles"} résumé
              <select name={k} defaultValue={p?.[k]}>
                <option value="">Choose PDF</option>
                {files.map((f) => (
                  <option key={f._id} value={f._id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p>Upload PDFs in Outreach → Résumés.</p>
        <label>
          Minimum matching skills · 0 for any
          <input
            type="number"
            min={0}
            max={20}
            name="minSkills"
            defaultValue={p?.minSkills || 0}
          />
        </label>
        <label>
          <input
            type="checkbox"
            name="early"
            defaultChecked={p?.early ?? true}
          />{" "}
          Fresher and internship signals in title or description
        </label>
        <label>
          <input
            type="checkbox"
            name="automatic"
            defaultChecked={p?.automatic ?? true}
          />{" "}
          Scan automatically with the GitHub schedule
        </label>
        <button className="primary">Save preferences</button>
      </form>
    </details>
  );
}
function Card({ j, account, files, run }) {
  const [answer, setAnswer] = useState("");
  const p = account.search;
  const action = (action, extra = {}) => run("/" + j._id, { action, ...extra });
  const [recipient, to] = useState("");
  const missing = p.skills
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x && !j.matched.includes(x));
  const suggested =
    j.description.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi) || [];
  return (
    <section>
      <header>
        <div>
          <p>
            {j.company} · {j.location} ·{" "}
            {j.board.startsWith("https:")
              ? new URL(j.board).hostname
              : j.board.split(":")[0]}
          </p>
          <h2>{j.title}</h2>
          <p>Destination · {new URL(j.url).hostname}</p>
        </div>
        <b className="text-emerald-300">
          {j.delivery || j.tracked || (!j.read ? "New" : "Viewed")}
        </b>
      </header>
      <p>
        {j.fresher ? "Fresher signal · " : ""}
        {j.score !== null ? j.score + "% of your skills mentioned · " : ""}
        {j.matched.join(", ")} {j.yearMatch ? "· Year mentioned" : ""}
      </p>
      <p>
        First seen {new Date(j.createdAt).toLocaleDateString()} · Checked{" "}
        {new Date(j.seen).toLocaleString()}
      </p>
      <div className="actions">
        <a
          className="text-emerald-300 underline"
          target="_blank"
          rel="noreferrer"
          href={j.url}
          onClick={() => action("read")}
        >
          Open listing / apply ↗
        </a>
        {!j.tracked && (
          <button onClick={() => action("save")}>Save to board</button>
        )}
        {(!j.tracked || j.tracked === "wishlist") && (
          <button
            onClick={() =>
              confirm(
                "Already submitted on the employer site? This records it only.",
              ) && action("applied")
            }
          >
            Mark applied
          </button>
        )}
        <button onClick={() => action("hide")}>Dismiss</button>
      </div>
      <details>
        <summary>Requirements & application answers</summary>
        <p>
          {j.description ||
            "Read the full job description on the employer site."}
        </p>
        <p>
          Profile terms absent from listing · {missing.join(", ") || "None"}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await action("answer", {
              question: e.currentTarget.elements.question.value,
            });
            if (r) setAnswer(r.answer);
          }}
        >
          <label>
            Application question
            <input
              name="question"
              required
              maxLength={200}
              defaultValue="Why am I a good fit? Identify any required skills missing from my profile separately."
            />
          </label>
          <p>
            Sends your pitch, skills, question and listing to Gemini. Review
            generated text before use.
          </p>
          <button>Draft answer</button>
        </form>
        {answer && (
          <textarea
            aria-label="Draft answer"
            rows={7}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
        )}
      </details>
      {!j.delivery && (!j.tracked || j.tracked === "wishlist") && (
        <details>
          <summary>Apply by email · review and send</summary>
          <p>
            Only use an application address authorized by the employer. Check
            the original posting.{" "}
            {suggested.length
              ? "Unverified addresses in listing: " + suggested.join(", ")
              : ""}
          </p>
          {suggested.length > 0 && (
            <div className="actions">
              {[...new Set(suggested)].map((email) => (
                <button key={email} type="button" onClick={() => to(email)}>
                  Use {email}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = Object.fromEntries(new FormData(e.currentTarget));
              action("email", {
                ...v,
                confirmed: true,
                sender: account.sender,
              });
            }}
          >
            <label>
              Application email
              <input
                type="email"
                name="email"
                value={recipient}
                onChange={(e) => to(e.target.value)}
                required
              />
            </label>
            <label>
              Subject
              <input
                name="subject"
                required
                maxLength={200}
                defaultValue={(
                  "Application for " +
                  j.title +
                  " | " +
                  p.signature
                ).slice(0, 200)}
              />
            </label>
            <label>
              Application body
              <textarea
                name="body"
                required
                rows={10}
                minLength={20}
                maxLength={4000}
                defaultValue={[
                  "Dear Hiring Team,",
                  "I’m applying for the " +
                    j.title +
                    " position at " +
                    j.company +
                    ".",
                  p.pitch,
                  j.matched.length
                    ? "My relevant skills include " + j.matched.join(", ") + "."
                    : "",
                  "I’ve attached my résumé and would welcome a conversation about the role.",
                  "Best regards,\n" + p.signature,
                ]
                  .filter(Boolean)
                  .join("\n\n")}
              />
            </label>
            <label>
              Attached résumé
              <select name="cv" required defaultValue={j.cv}>
                <option value="">Choose résumé</option>
                {files.map((f) => (
                  <option key={f._id} value={f._id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" required /> I verified the address and
              reviewed the message and PDF. Send immediately outside scheduled
              hours if needed.
            </label>
            {account.sender && !account.paused ? (
              <button className="primary">
                Apply now from {account.sender} to {recipient || "recipient"}
              </button>
            ) : (
              <p>Connect Gmail and resume delivery in Outreach first.</p>
            )}
          </form>
        </details>
      )}
    </section>
  );
}
export default function Discover() {
  const [data, set] = useState(null),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [q, search] = useState(
      () => new URLSearchParams(location.search).get("company") || "",
    ),
    [fresh, toggle] = useState(false),
    [limit, more] = useState(20);
  async function run(path, v) {
    wait(true);
    try {
      const r = path ? (await api.post(base + path, v)).data : null;
      set((await api.get(base)).data);
      if (path) window.dispatchEvent(new Event("jobsUpdated"));
      say(r?.message || "");
      return r;
    } catch (e) {
      say(
        e.response?.data?.message ||
          "Request interrupted. Check Outreach and Gmail before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run();
  }, []);
  if (!data)
    return (
      <div>
        {msg || "Loading openings…"}
        <button onClick={() => run()}> Retry</button>
      </div>
    );
  const { jobs, account, files, stats } = data;
  const unseen = jobs.filter((j) => !j.read && !j.tracked && !j.delivery);
  const results = (fresh ? unseen : jobs)
    .filter((j) =>
      [j.title, j.location, j.company]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
    )
    .sort((a, b) => b.score - a.score);
  return (
    <fieldset className="reach" disabled={busy}>
      <header>
        <div>
          <h1>Job discovery</h1>
          <p>
            Import sources under Watchlist &amp; application profile. Scans
            never apply for you.
          </p>
          <p>
            {unseen.length} new matches ·{" "}
            {account?.scanAt
              ? new Date(account.scanAt).toLocaleString()
              : "Save preferences to begin"}
          </p>
        </div>
        <div className="actions">
          <button onClick={() => run()}>Refresh</button>
          <button
            className="primary"
            disabled={!account?.search?.boards?.length}
            onClick={() => run("/scan", {})}
          >
            Scan next boards
          </button>
        </div>
      </header>
      <div className="metrics">
        {[
          "wishlist",
          "applied",
          "screening",
          "interview",
          "offer",
          "rejected",
        ].map((s) => (
          <section key={s}>
            <p>{s}</p>
            <strong>{stats.filter((x) => x === s).length}</strong>
          </section>
        ))}
      </div>
      <Setup p={account?.search} files={files} run={run} />
      <p>{account?.scanSummary}</p>
      {!!account?.search?.boards?.length && (
        <details>
          <summary>
            {account.search.boards.length} saved sources · next scan starts at{" "}
            {(account.scanCursor || 0) + 1}
          </summary>
          <p>
            Public site scans sample up to 12 linked roles. Dynamic and sign-in
            pages may require manual checks. Listings disappear after 24 hours
            without a successful refresh.
          </p>
          <div className="max-h-64 overflow-y-auto">
            {account.search.boards.map((b, i) => (
              <p key={b}>
                {i + 1}.{" "}
                {b.startsWith("https://") ? (
                  <a
                    className="underline"
                    href={b}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {b}
                  </a>
                ) : (
                  b
                )}
              </p>
            ))}
          </div>
        </details>
      )}
      {(busy || msg) && (
        <div className="notice sticky top-16 z-10" role="status">
          {busy ? "Working…" : msg}
        </div>
      )}
      <header>
        <input
          aria-label="Filter openings"
          placeholder="Title, company or city"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={fresh}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          New only
        </label>
        <p>{results.length} openings</p>
      </header>
      {!results.length && (
        <section>
          No matches yet. Save your boards, scan and check the filters.
        </section>
      )}
      {results.slice(0, limit).map((j) => (
        <Card
          key={j._id + JSON.stringify(account.search)}
          {...{ j, account, files, run }}
        />
      ))}
      {results.length > limit && (
        <button onClick={() => more(limit + 20)}>Show more</button>
      )}
    </fieldset>
  );
}
