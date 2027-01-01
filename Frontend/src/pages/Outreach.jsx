import { useLocation } from "react-router-dom";
import {
  Settings,
  Templates,
  ContactTools,
  Jobs,
  ResumeText,
  Analytics,
  exportRows,
} from "./OutreachTools";
import { useState, useEffect, useRef } from "react";
import api from "../api/axios";

import "./outreach.css";

const endpoint = "/outreach";
const post = (path, data) =>
  api.post(endpoint + path, data).then((r) => r.data);
async function encoded(file) {
  if (!file?.size || file.size > 2097152)
    throw Error("Choose a file up to 2 MiB.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("File read failed"));
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.readAsDataURL(file);
  });
}
function Editor({ row, save }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      <label>
        Subject
        <input
          required
          name="subject"
          maxLength={200}
          defaultValue={row.subject}
        />
      </label>
      <label>
        Message
        <textarea required name="body" rows={9} defaultValue={row.body} />
      </label>
      <label>
        Follow-up · leave blank to disable
        <textarea name="follow" rows={4} defaultValue={row.follow} />
      </label>
      <button className="primary">Save draft</button>
    </form>
  );
}
export default function Outreach() {
  const [data, setData] = useState({ leads: [], files: [], sources: [] });
  const [schedule, setSchedule] = useState("");
  const [core, setCore] = useState(false);
  const [selected, select] = useState([]);
  const [limit, setLimit] = useState(100);
  const suggestedEmail = useLocation().state?.email;
  const task = useLocation().state?.task;
  const [pane, switchPane] = useState(task==="resume"?"Compose":"Contacts");
  const [q, search] = useState(
    () => new URLSearchParams(location.search).get("company") || "",
  );
  const [status, filter] = useState("");
  const [notice, say] = useState("");
  const [busy, setBusy] = useState(false);
  const [fit, setFit] = useState("");
  const [found, show] = useState(null);
  const started = useRef(false);
  const { account, files, leads, sources, ai } = data;
  useEffect(() => {
    if (busy || !account?.sender || account.paused) return;
    let active = true,
      pending = false;
    const timer = setInterval(async () => {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const r = await api.get(endpoint);
        if (active) setData(r.data);
      } catch {
      } finally {
        pending = false;
      }
    }, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [busy, account?.sender, account?.paused]);
  const campaignAction = (campaign, action) =>
    run(() => post("/campaign", { campaign, action }));

  const visible = leads.filter(
    (x) =>
      (!status || x.status === status) &&
      [x.name, x.company, x.email, x.location, x.campaign, x.role]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const chosen = visible.filter((x) => selected.includes(x._id));
  const stop = useRef(false);
  const [progress, setProgress] = useState("");
  const queued = chosen.filter((x) => x.status === "queued");
  function sendNow() {
    const batch = queued.slice(0, 50);
    if (
      !confirm(
        "Send up to " +
          batch.length +
          " separate emails now from " +
          account.sender +
          "? This overrides working hours and spacing. Daily limit: " +
          (account.prefs?.daily ?? 10) +
          ". Future and paused messages stay queued. Keep this page open.\n\n" +
          batch.map((x) => x.email).join("\n"),
      )
    )
      return;
    stop.current = false;
    run(async () => {
      let sent = 0,
        skipped = 0,
        reason = "";
      try {
        for (const x of batch) {
          if (stop.current) {
            reason = "Stopped.";
            break;
          }
          setProgress(
            "Sending " +
              (sent + skipped + 1) +
              " of " +
              batch.length +
              " · Keep this tab open",
          );
          const result = await post("/send-now", {
            id: x._id,
            updatedAt: x.updatedAt,
          });
          if (result.status === "sent") sent++;
          else if (result.status === "skipped") skipped++;
          else {
            reason =
              {
                paused: "Resume delivery or reconnect Gmail.",
                disabled: "Enable OUTREACH_ENABLED on the server.",
                limit: "Daily limit reached or delivery paused.",
                uncertain:
                  "Delivery uncertain. Check Gmail Sent before resuming.",
              }[result.status] || "Stopped.";
            break;
          }
        }
      } catch {
        reason = "Interrupted. Check Gmail Sent and refresh before retrying.";
      } finally {
        setProgress("");
      }
      return { message: sent + " sent · " + skipped + " skipped. " + reason };
    });
  }
  const drafts = chosen.filter((x) => x.status === "draft");
  const initial = chosen.filter((x) => ["draft", "new"].includes(x.status));
  const sent = leads.filter((x) => x.sent).length;
  const groups = new Map();
  for (const x of leads) {
    if (!x.campaign) continue;
    const g = groups.get(x.campaign) || { sent: 0, queued: 0, replied: 0 };
    if (x.sent) g.sent++;
    if (x.replied) g.replied++;
    if (x.status === "queued") g.queued++;
    groups.set(x.campaign, g);
  }
  const replies = leads.filter((x) => x.replied && x.sent).length;
  const counts = {
    Contacts: leads.length,
    Queued: leads.filter((x) => x.status === "queued").length,
    Sent: sent,
    Replies: replies,
    "Reply rate": sent ? Math.round((100 * replies) / sent) + "%" : "—",
  };
  async function run(operation, preserveSelection = false) {
    setBusy(true);
    say("");
    try {
      const result = await operation?.();
      const response = await api.get(endpoint);
      setData(response.data);
      if (!preserveSelection) select([]);
      say(result?.message || "");
    } catch (e) {
      say(e.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.has("code") || params.has("error")) {
      window.history.replaceState(null, "", "/outreach");
      const state = sessionStorage.getItem("mailState");
      sessionStorage.removeItem("mailState");
      if (!state || state !== params.get("state") || !params.has("code")) {
        run(async () => ({ message: "Connection cancelled. Try again." }));
        return;
      }
      run(() => post("/callback", { state, code: params.get("code") }));
    } else run();
  }, []);
  function submit(handler) {
    return (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(e.currentTarget));
      run(() => handler(values));
    };
  }
  function connect() {
    run(async () => {
      const { url, state } = await post("/connect");
      sessionStorage.setItem("mailState", state);
      window.location.assign(url);
    });
  }
  const control = (action) => run(() => post("/control", { action }));
  const patch = (x, body) => run(() => api.patch(endpoint + "/" + x._id, body));
  function approve() {
    if (
      window.confirm(
        "Queue " +
          drafts.length +
          " reviewed messages from " +
          account.sender +
          " including any follow-ups shown?",
      )
    )
      run(() =>
        post("/approve", {
          schedule: schedule ? new Date(schedule).toISOString() : undefined,
          items: drafts.map((x) => ({ id: x._id, updatedAt: x.updatedAt })),
        }),
      );
  }
  return (
    <>
      {progress && (
        <div
          role="status"
          style={{
            position: "fixed",
            bottom: 24,
            left: "10%",
            zIndex: 1000,
            background: "#12202e",
            color: "white",
            padding: 16,
          }}
        >
          {progress}{" "}
          <button
            onClick={() => {
              stop.current = true;
              setProgress("Stopping after current message…");
            }}
          >
            Stop batch
          </button>
        </div>
      )}
      <fieldset className="reach" disabled={busy}>
        <header>
          <div>
            <h1>Recruiter outreach</h1>
            <p>{account?.sender ? (account.paused ? "Delivery paused" : "Delivery enabled") + " · " + account.sender : "Connect Gmail to send messages."}</p>
          </div>
          <button onClick={() => run()}>Refresh</button>
        </header>
        <div className="actions switches">
          {["Contacts", "Compose", "Delivery", "Reports"].map((t) => (
            <button
              key={t}
              aria-pressed={pane === t}
              onClick={() => switchPane(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <p role="note">{{Contacts:"Add or select recipients, then open Compose.",Compose:"Choose a résumé and draft your message. Review it below before approval.",Delivery:"Control Gmail, sending times and the queue.",Reports:"Compare campaign results and reply rates."}[pane]}</p>
        <div className="metrics" hidden={pane==="Compose"}>
          {Object.entries(counts).map(([label, n]) => (
            <section key={label}>
              <p>{label}</p>
              <strong>{n}</strong>
            </section>
          ))}
        </div>
        <div role="status" className="notice">
          {busy ? "Working…" : notice}
        </div>
        <section hidden={pane !== "Delivery" && (!!account?.sender || pane!=="Contacts")}>
          <header>
            <div>
              <h2>{account?.sender || "Connect your Gmail"}</h2>
              <p>
                {account?.sender
                  ? (account.paused ? "Paused" : "Enabled") +
                    (account.testMode && !account.paused
                      ? " · Last worker check used local test mode (all hours)"
                      : ` · Mon–Fri, ${account.prefs?.start ?? 10}:00–${account.prefs?.end ?? 16}:00 IST`) +
                    ` · up to ${account.prefs?.daily ?? 10} messages per day`
                  : "Send messages and check thread metadata for replies."}
              </p>
            </div>
            {account?.sender ? (
              <div className="actions">
                <button
                  className="primary"
                  onClick={() => control(account.paused ? "resume" : "pause")}
                >
                  {account.paused ? "Resume delivery" : "Pause"}
                </button>
                <button onClick={() => control("disconnect")}>
                  Disconnect
                </button>
              </div>
            ) : (
              <button onClick={connect}>Connect Gmail</button>
            )}
          </header>
          {account?.sender && !account.paused && (
            <p>
              {!account.lastTick ||
              Date.now() - Date.parse(account.lastTick) > 4500000
                ? "No recent delivery check. Check GitHub Actions or your worker logs."
                : "Worker checked at " +
                  new Date(account.lastTick).toLocaleTimeString() +
                  "."}
              {account.next &&
                Date.parse(account.next) > Date.now() &&
                " Next slot no earlier than " +
                  new Date(account.next).toLocaleString() +
                  "."}
              {!leads.some((x) => x.status === "queued") &&
                " No initial messages queued. Select a contact, create a draft, then select the reviewed draft and approve it."}
            </p>
          )}
          <p>
            Delivery requires scheduled checks or a running worker. Pausing also
            stops reply checks. In-flight mail may finish.
          </p>
        </section>
        <div className="panels">
          <details open={!!suggestedEmail || task==="import"} hidden={pane !== "Contacts"}>
            <summary>Add contacts</summary>
            <form onSubmit={submit((v) => post("/import", v))}>
              <label>
                Paste up to 1,000 addresses
                <textarea
                  required
                  name="addresses"
                  rows={5}
                  placeholder="One per line, or separated by commas or semicolons"
                />
              </label>
              <button>Import addresses</button>
            </form>
            <form onSubmit={submit((v) => post("/import", { rows: [v] }))}>
              <input
                name="company"
                defaultValue={
                  new URLSearchParams(location.search).get("company") || ""
                }
                placeholder="Company (optional)"
              />
              <input
                required
                type="email"
                name="email"
                defaultValue={suggestedEmail}
                placeholder="Recruiting email"
              />
              <input name="name" placeholder="First name (optional)" />
              <input name="note" placeholder="Personal sentence (optional)" />
              <button>Add contact</button>
            </form>
            <form
              onSubmit={submit(async ({ file }) => {
                const b = await encoded(file);
                return post(
                  "/import",
                  /\.xlsx$/i.test(file.name)
                    ? { xlsx: b }
                    : { csv: await file.text() },
                );
              })}
            >
              <label>
                CSV or Excel · up to 1,000 rows
                <input required type="file" name="file" accept=".csv,.xlsx" />
              </label>
              <p>
                Only email is required. Optional headers include company, name,
                location, role, source and note.
              </p>
              <button>Import file</button>
            </form>
            <form
              onSubmit={submit(async ({ company }) =>
                show(await post("/discover", { company })),
              )}
            >
              <label>
                Scan a public careers page
                <select name="company" required>
                  <option value="">Choose company</option>
                  {sources.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <button>Find recruiting emails</button>
            </form>
            {sources.map((company) => (
              <div key={company}>
                <label>
                  <input
                    type="checkbox"
                    checked={account?.watch?.includes(company) || false}
                    onChange={(e) =>
                      run(() =>
                        post("/watch", { company, enabled: e.target.checked }),
                      )
                    }
                  />{" "}
                  Scan {company} daily
                </label>
              </div>
            ))}
            <p>
              Daily scans add new, unverified contacts for review only. Scans
              run independently of delivery. Uncheck to stop.
            </p>
            {found && (
              <div>
                <a href={found.source} target="_blank" rel="noreferrer">
                  Verify on {found.company} careers ↗
                </a>
                {!found.emails.length && (
                  <p>No public recruiting addresses found.</p>
                )}
                {found.emails.map((email) => (
                  <button
                    key={email}
                    onClick={() =>
                      run(() =>
                        post("/import", {
                          rows: [
                            {
                              company: found.company,
                              email,
                              source: found.source,
                            },
                          ],
                        }),
                      )
                    }
                  >
                    + {email}
                  </button>
                ))}
              </div>
            )}
          </details>
          <details open={task==="resume"} hidden={pane !== "Compose"}>
            <summary>Résumés ({files.length})</summary>
            <form
              onSubmit={submit(async ({ label, file }) =>
                post("/resume", { label, data: await encoded(file) }),
              )}
            >
              <input
                name="label"
                placeholder="Label, e.g. Backend v1"
                required
              />
              <label>
                PDF · max 2 MiB
                <input name="file" type="file" accept=".pdf" required />
              </label>
              <button>Upload résumé</button>
            </form>
            {files.map((x) => (
              <header key={x._id}>
                {x.label}
                <button
                  onClick={() =>
                    run(() => api.delete(endpoint + "/resume/" + x._id))
                  }
                >
                  Remove
                </button>
              </header>
            ))}
          </details>
          <details hidden={pane !== "Compose"} open={pane === "Compose"}>
            <summary>Compose campaign</summary>
            <label>
              Message style
              <select
                value={core ? "core" : "personalized"}
                onChange={(e) => setCore(e.target.value === "core")}
              >
                <option value="personalized">Personalized by role</option>
                <option value="core">Core email · no company</option>
              </select>
            </label>
            {core ? (
              <form
                onSubmit={submit((v) => {
                  if (
                    initial.some((x) => x.status === "draft") &&
                    !confirm("Replace selected drafts?")
                  )
                    return;
                  return post("/draft", {
                    ...v,
                    ids: initial.map((x) => x._id),
                    core: true,
                    ai: false,
                    remind: !!v.remind,
                  });
                })}
              >
                <p>
                  Each contact gets a separate message. We add a greeting and
                  sign-off. Your body stays unchanged. No company, contact notes
                  or Gemini.
                </p>
                <Templates {...{ account, run, post }} />
                <input name="campaign" placeholder="Campaign name" required />
                <label>
                  Role for tracking
                  <input
                    name="role"
                    defaultValue={
                      account?.coreEmail?.role || "software engineering"
                    }
                    required
                  />
                </label>
                <label>
                  Subject
                  <input
                    required
                    name="subject"
                    maxLength={200}
                    defaultValue={
                      account?.coreEmail?.subject ||
                      "Software engineering internships and graduate openings"
                    }
                  />
                </label>
                <label>
                  Full body · include your request
                  <textarea
                    name="pitch"
                    rows={14}
                    maxLength={1500}
                    required
                    defaultValue={account?.coreEmail?.pitch}
                    placeholder="Introduce yourself, describe a project, and ask about openings. Leave out greeting and sign-off."
                  />
                </label>
                <label>
                  Signature
                  <input
                    name="signature"
                    required
                    defaultValue={account?.coreEmail?.signature}
                    placeholder="Full name"
                  />
                </label>
                <button
                  type="button"
                  onClick={(e) => {
                    const v = Object.fromEntries(
                      new FormData(e.currentTarget.form),
                    );
                    run(
                      () =>
                        post("/core-email", {
                          subject: v.subject,
                          signature: v.signature,
                          role: v.role,
                          pitch: v.pitch,
                        }),
                      true,
                    );
                  }}
                >
                  Save core email
                </button>
                <select name="cv" required>
                  <option value="">Choose résumé</option>
                  {files.map((f) => (
                    <option key={f._id} value={f._id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <label>
                  <input type="checkbox" name="remind" /> One follow-up after{" "}
                  {account?.prefs?.days || 7} days without a thread reply
                </label>
                <button disabled={!initial.length}>
                  Draft for {initial.length} selected
                </button>
              </form>
            ) : (
              <>
                <p>
                  Select a contact below first. For a template draft, leave
                  Gemini unchecked.
                </p>
                <form
                  onSubmit={submit((v) => {
                    if (
                      initial.some((x) => x.status === "draft") &&
                      !confirm("Replace selected drafts?")
                    )
                      return;
                    return post("/draft", {
                      ...v,
                      aiCV: v.aiCV || undefined,
                      ids: initial.map((x) => x._id),
                      ai: !!v.ai,
                      research: !!v.research,
                      remind: !!v.remind,
                    });
                  })}
                >
                  <input name="campaign" placeholder="Campaign name" required />
                  <input
                    name="role"
                    placeholder="Default target role"
                    required
                  />
                  <ResumeText />{" "}
                  <textarea
                    name="pitch"
                    rows={4}
                    placeholder="Introduce yourself, skills and projects"
                    required
                    maxLength={1500}
                  />
                  <input
                    required
                    name="signature"
                    placeholder="Your full name"
                  />
                  <select name="cv" required>
                    <option value="">Default résumé</option>
                    {files.map((x) => (
                      <option value={x._id} key={x._id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                  <select name="aiCV">
                    <option value="">AI roles use default résumé</option>
                    {files.map((x) => (
                      <option value={x._id} key={x._id}>
                        AI roles · {x.label}
                      </option>
                    ))}
                  </select>
                  <label>
                    <input type="checkbox" name="remind" /> One follow-up after{" "}
                    {account?.prefs?.days || 7} days without a thread reply
                  </label>
                  <label>
                    <input type="checkbox" name="ai" disabled={!ai} /> Send
                    pitch, company and role to Gemini (max 10). After 12
                    seconds, unfinished drafts use your original pitch.
                    {!ai && " · not configured"}
                  </label>
                  {ai && (
                    <label>
                      <input type="checkbox" name="research" /> Include saved
                      company research when using Gemini
                    </label>
                  )}
                  <button disabled={!initial.length}>
                    Draft for {initial.length} selected
                  </button>
                </form>
              </>
            )}
          </details>
        </div>
        <details hidden={pane !== "Compose"}>
          <summary>Job fit</summary>
          <form
            onSubmit={submit(async (v) =>
              setFit((await post("/match", v)).answer),
            )}
          >
            <ResumeText />{" "}
            <textarea
              name="pitch"
              placeholder="Your skills and projects"
              required
              maxLength={2500}
            />
            <textarea
              name="job"
              placeholder="Paste a job description"
              required
              maxLength={2500}
            />
            <button disabled={!ai}>
              {ai ? "Compare with Gemini" : "Gemini not configured"}
            </button>
          </form>
          <p className="whitespace-pre-wrap">{fit}</p>
        </details>
        <div hidden={pane !== "Delivery"}>
          <div className="panels">
            <section>
              <h2>Queue progress</h2>
              <p>
                {counts.Queued} pending · {sent} sent ·{" "}
                {
                  leads.filter((x) =>
                    ["uncertain", "bounced"].includes(x.status),
                  ).length
                }{" "}
                need review
              </p>
              <progress max={sent + counts.Queued || 1} value={sent} />
              <p>
                {account?.prefs?.background
                  ? "Minimum time between first and last queued send: " +
                    Math.ceil(
                      (Math.max(0, counts.Queued - 1) *
                        account.prefs.interval) /
                        60,
                    ) +
                    " min, excluding pauses, daily caps and sleep."
                  : "Use Delivery settings for background processing."}
              </p>
            </section>
            <Settings {...{ account, post, submit }} />
            <Jobs {...{ post, submit }} />
          </div>
        </div>
        <div hidden={pane !== "Reports"}>
          <Analytics leads={leads} files={files} />
        </div>
        {pane === "Reports" && groups.size > 0 && (
          <details>
            <summary>Campaign performance</summary>
            {[...groups].map(([name, g]) => (
              <header key={name}>
                <span>{name}</span>
                <div className="actions">
                  <button
                    onClick={() => {
                      switchPane("Contacts");
                      search(name);
                      filter("");
                      select([]);
                    }}
                  >
                    View
                  </button>
                  <button
                    onClick={() =>
                      campaignAction(
                        name,
                        account?.holds?.includes(name) ? "resume" : "pause",
                      )
                    }
                  >
                    {account?.holds?.includes(name)
                      ? "Resume campaign"
                      : "Pause campaign"}
                  </button>
                  <button
                    onClick={() =>
                      confirm(
                        "Return queued messages to draft and stop pending follow-ups for " +
                          name +
                          "?",
                      ) && campaignAction(name, "cancel")
                    }
                  >
                    Cancel pending
                  </button>
                </div>
                <p>
                  {g.queued} queued · {g.sent} sent · {g.replied} replies
                </p>
              </header>
            ))}
          </details>
        )}
        {pane === "Contacts" && (
          <header>
            <p>
              Select contacts, then open Compose. Review drafts here before
              approving delivery.
            </p>
            <button className="primary" onClick={() => switchPane("Compose")}>
              Compose ({initial.length}) →
            </button>
          </header>
        )}
        <section hidden={pane === "Reports"}>
          <header>
            <h2>Contacts & messages</h2>
            <button
              type="button"
              className="primary"
              disabled={!queued.length || !account?.sender || account.paused}
              onClick={sendNow}
            >
              Send now ({Math.min(queued.length, 50)})
            </button>
            <label>
              Earliest send · local time
              <input
                type="datetime-local"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
              />
            </label>
            <button onClick={() => exportRows(visible)}>
              Export filtered CSV
            </button>
            <button
              disabled={!initial.length}
              onClick={() =>
                confirm(
                  "Delete " + initial.length + " selected unsent contacts?",
                ) &&
                run(() => post("/remove", { ids: initial.map((x) => x._id) }))
              }
            >
              Delete selected
            </button>
            <button
              className="primary"
              disabled={!drafts.length || !account?.sender}
              onClick={approve}
            >
              Approve & queue ({drafts.length})
            </button>
          </header>
          <div className="actions">
            <input
              type="search"
              placeholder="Company, location, campaign…"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                select([]);
              }}
            />
            <select
              value={status}
              onChange={(e) => {
                filter(e.target.value);
                select([]);
              }}
            >
              <option value="">All stages</option>
              {[...new Set(leads.map((x) => x.status))].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              onClick={() =>
                select(
                  selected.length
                    ? []
                    : visible
                        .filter((x) =>
                          status === "queued"
                            ? x.status === "queued"
                            : ["new", "draft"].includes(x.status),
                        )
                        .slice(
                          0,
                          Math.min(limit, status === "queued" ? 50 : 100),
                        )
                        .map((x) => x._id),
                )
              }
            >
              {selected.length
                ? "Clear selection"
                : status === "queued"
                  ? "Select up to 50 queued"
                  : "Select up to 100"}
            </button>
          </div>
          {!visible.length && (
            <p className="py-8 text-center">
              No matching contacts. Add an address or import a file above.
            </p>
          )}
          {visible.slice(0, limit).map((x) => (
            <article key={x._id}>
              <header>
                <label>
                  <input
                    type="checkbox"
                    disabled={!["draft", "new", "queued"].includes(x.status)}
                    checked={selected.includes(x._id)}
                    onChange={(e) =>
                      select(
                        e.target.checked
                          ? [...selected, x._id]
                          : selected.filter((i) => i !== x._id),
                      )
                    }
                  />{" "}
                  {x.company && x.company + " · "}
                  {x.email}
                </label>
                <b>{x.status}</b>
              </header>
              <p>
                {[
                  x.name,
                  x.location,
                  x.campaign,
                  x.role,
                  files.find((f) => f._id === x.cv)?.label,
                  x.sender,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {x.replyLabel && (
                <p>Reply signal · {x.replyLabel} · Verify in Gmail</p>
              )}
              {!x.company && (
                <p>Domain · {x.email.split("@")[1]} (unverified)</p>
              )}
              {x.sent && (
                <details>
                  <summary>Contact history</summary>
                  {["createdAt", "sent", "followed", "checked", "replied"]
                    .filter((k) => x[k])
                    .map((k) => (
                      <p key={k}>
                        {k} · {new Date(x[k]).toLocaleString()}
                      </p>
                    ))}
                  {x.replyLabel === "resume" && (
                    <p>
                      Suggested reply · Thank you for getting back to me. I’ve
                      attached my résumé for your review. Please let me know if
                      any other details would be helpful.
                    </p>
                  )}
                </details>
              )}
              <ContactTools {...{ x, submit, post, run, account }} />
              {x.source && <p>{x.source}</p>}
              {x.sent && (
                <p>
                  Sent {new Date(x.sent).toLocaleString()}
                  {x.followed
                    ? " · Followed up " + new Date(x.followed).toLocaleString()
                    : ""}
                  {x.replied
                    ? " · Reply " + new Date(x.replied).toLocaleString()
                    : ""}
                </p>
              )}
              {x.draftSource && x.status === "draft" && (
                <p>
                  {x.draftSource === "fallback"
                    ? "Template fallback · Gemini unavailable or time limit reached. Review your original pitch."
                    : "Draft source · " + x.draftSource}
                </p>
              )}
              {x.status === "uncertain" && (
                <p>
                  Check Gmail Sent before further contact. Automatic retry
                  disabled.
                </p>
              )}
              {x.body && (
                <details>
                  <summary>Review · {x.subject}</summary>
                  {x.status === "draft" ? (
                    <Editor
                      key={x.updatedAt}
                      row={x}
                      save={(v) => patch(x, v)}
                    />
                  ) : (
                    <div className="whitespace-pre-wrap">
                      {x.body}
                      {x.follow && "\n\nFollow-up\n" + x.follow}
                    </div>
                  )}
                </details>
              )}
              <div className="actions">
                {x.status === "queued" && (
                  <button onClick={() => patch(x, { action: "cancel" })}>
                    Return to draft
                  </button>
                )}
                {["sent", "followed", "uncertain", "auto-reply"].includes(
                  x.status,
                ) && (
                  <button onClick={() => patch(x, { action: "replied" })}>
                    Mark replied
                  </button>
                )}
                {x.status === "replied" &&
                  (x.application ? (
                    <span>On board</span>
                  ) : (
                    <form onSubmit={submit((v) => post("/board/" + x._id, v))}>
                      <select name="status">
                        {["wishlist", "screening", "interview", "rejected"].map(
                          (stage) => (
                            <option key={stage}>{stage}</option>
                          ),
                        )}
                      </select>
                      <button>Add to board</button>
                    </form>
                  ))}
                {!["blocked", "sending", "uncertain"].includes(x.status) && (
                  <button
                    onClick={() =>
                      confirm(
                        "Permanently stop outreach to " + x.email + "?",
                      ) && patch(x, { action: "stop" })
                    }
                  >
                    Do not contact
                  </button>
                )}
              </div>
            </article>
          ))}
          {limit < visible.length && (
            <button onClick={() => setLimit(limit + 50)}>
              Show more ({visible.length - limit} remaining)
            </button>
          )}
        </section>
      </fieldset>
    </>
  );
}
