import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import "./outreach.css";
const norm = (s) => (s || "").trim().replace(/\s+/g, " ").toLowerCase();
const kinds = ["Interview", "Referral", "Follow-up"];
const local = (d) =>
  new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const active = (e) => ["Planned", "Requested"].includes(e.status);
const date = (d) =>
  new Date(d).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const link = (page, c) => "/" + page + "?company=" + encodeURIComponent(c);
export default function Workspace() {
  const { user } = useAuth();
  const [data, set] = useState(),
    [tab, view] = useState("Today"),
    [q, search] = useState(""),
    [edit, open] = useState(null),
    [busy, wait] = useState(false),
    [error, say] = useState(""),
    [filter, choose] = useState("All");
  async function load() {
    try {
      set((await api.get("/workspace")).data);
      say("");
    } catch {
      say("Unable to refresh your workspace. Check the API connection.");
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function save(path, v) {
    wait(true);
    say("");
    try {
      if (v) await api.post("/workspace/" + path, v);
      else await api.delete("/workspace/" + path);
      open(null);
      await load();
    } catch (e) {
      say(
        e.response?.data?.message ||
          "Could not confirm this change. Refresh before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  if (!data)
    return (
      <div>
        {error || "Loading workspace…"}{" "}
        {error && <button onClick={load}>Retry</button>}
      </div>
    );
  const { applications, targets, matches, contacts, events } = data;
  const map = new Map();
  function row(name) {
    const k = norm(name);
    if (!map.has(k))
      map.set(k, {
        name,
        contacts: [],
        matches: [],
        applications: [],
        events: [],
      });
    return map.get(k);
  }
  targets.forEach((t) => Object.assign(row(t.name), t));
  for (const [field, list] of Object.entries({
    contacts,
    matches,
    applications,
    events,
  }))
    for (const x of list) if (norm(x.company)) row(x.company)[field].push(x);
  const companies = [...map.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const selected = map.get(norm(edit?.company));
  const due = applications
    .filter(
      (a) =>
        a.follow_up_date &&
        !["rejected", "withdrawn", "offer"].includes(a.status),
    )
    .map((a) => ({
      company: a.company,
      when: a.follow_up_date,
      title: a.role_title,
      kind: "Follow-up",
      status: "Planned",
      reminder: true,
    }));
  const agenda = [...events, ...due].sort(
    (a, b) => Date.parse(a.when) - Date.parse(b.when),
  );
  const pending = agenda.filter(active);
  const session = (company = "", kind = "Interview") =>
    open({ company, kind, status: "Planned" });
  const research = (c) => open({ target: true, ...c });
  const show = (t) => {
    view(t);
    choose("All");
    search("");
  };
  function item(e, i) {
    const app = applications.find((a) => a._id === e.application);
    return (
      <article className="slot" key={e._id || i}>
        <div>
          <span className={"pill k" + kinds.indexOf(e.kind)}>{e.kind}</span>{" "}
          <b>{e.company}</b>
          <h2>{e.title}</h2>
          <p>
            {app?.role_title} {e.status} · {date(e.when)}{" "}
            {active(e) && new Date(e.when) < new Date() && " · Past due"}
          </p>
          {e.notes && (
            <details>
              <summary>Notes</summary>
              <p className="whitespace-pre-wrap">{e.notes}</p>
            </details>
          )}
        </div>
        {e.reminder ? (
          <Link to="/applications">Applications →</Link>
        ) : (
          <button onClick={() => open(e)}>Update</button>
        )}
      </article>
    );
  }
  const shown = agenda.filter(
    (e) =>
      (filter === "All" || filter === e.kind) &&
      norm(e.company + " " + e.title).includes(norm(q)),
  );
  return (
    <div className="reach hub">
      <header>
        <div>
          <p>
            {new Date().toLocaleDateString(undefined, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
          <h1>Welcome, {user?.firstname}</h1>
        </div>
        <div className="actions">
          <button onClick={() => research({})}>+ Company</button>
          <button className="primary" onClick={() => session()}>
            + Schedule
          </button>
        </div>
      </header>
      <div className="actions switches">
        {["Today", "Companies", "Agenda"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>
            {t}
          </button>
        ))}
      </div>
      {error && !edit && (
        <div role="alert">
          {error} <button onClick={load}>Refresh</button>
        </div>
      )}
      {tab === "Today" ? (
        <>
          <div className="tiles">
            {[
              ["Jobs matched", matches.length, "/jobs"],
              ["Applications", applications.length, "/board"],
              [
                "Referrals received",
                events.filter((e) => e.status === "Referred").length,
                "Referral",
              ],
              [
                "Interviews planned",
                events.filter((e) => e.kind === "Interview" && active(e))
                  .length,
                "Interview",
              ],
            ].map(([label, n, to]) => {
              const body = (
                <>
                  <span>{label}</span>
                  <strong>{n}</strong>
                </>
              );
              return to.startsWith("/") ? (
                <Link key={label} to={to}>
                  {body}
                </Link>
              ) : (
                <button
                  key={label}
                  onClick={() => {
                    show("Agenda");
                    choose(to);
                  }}
                >
                  {body}
                </button>
              );
            })}
          </div>
          <section className="shortcuts">
            <h2>Quick actions</h2>
            <div>
              <Link to="/jobs">Find openings</Link>
              <Link to="/outreach" state={{task:"import"}}>Import contacts</Link>
              <Link to="/outreach" state={{task:"resume"}}>Upload résumé</Link>
              <button onClick={()=>session("", "Referral")}>Track referral</button>
              <button onClick={()=>session("", "Interview")}>Schedule interview</button>
              <Link to="/board">View pipeline</Link>
            </div>
          </section>
          <div className="split">
            <section>
              <header>
                <h2>Next actions</h2>
                <button onClick={() => show("Agenda")}>All dates →</button>
              </header>
              {pending.length ? (
                pending.slice(0, 5).map(item)
              ) : (
                <p>
                  No upcoming tasks. Schedule an interview or a referral
                  reminder to get started.
                </p>
              )}
            </section>
            <section>
              <h2>Top matches</h2>
              {[...matches]
                .sort((a, b) => b.score - a.score)
                .slice(0, 4)
                .map((m, i) => (
                  <article key={i}>
                    <Link to={link("jobs", m.company)}>{m.title}</Link>
                    <p>
                      {m.company} ·{" "}
                      {m.score == null
                        ? "Skills unset"
                        : m.score + "% skill coverage"}
                    </p>
                  </article>
                ))}
              {!matches.length && (
                <p>
                  Add your preferred roles and career pages, then scan for
                  openings.
                </p>
              )}
              <div className="actions">
                <Link to="/jobs">Explore jobs →</Link>
              </div>
            </section>
          </div>
        </>
      ) : (
        <>
          <header>
            <input
              type="search"
              value={q}
              placeholder="Search companies or tasks"
              onChange={(e) => search(e.target.value)}
            />
            {tab === "Agenda" && (
              <select
                aria-label="Activity type"
                value={filter}
                onChange={(e) => choose(e.target.value)}
              >
                {["All", ...kinds].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            )}
          </header>
          {tab === "Agenda" ? (
            <section>
              <h2>Schedule & history</h2>
              {shown.length ? (
                shown.map(item)
              ) : (
                <p>No activities found. Use + Schedule to add one.</p>
              )}
            </section>
          ) : (
            <section>
              <h2>Company directory · {companies.length}</h2>
              <p>
                Saved companies and companies from current matches, contacts and
                applications. Expand a name to see details.
              </p>
              {companies
                .filter((c) => norm(c.name).includes(norm(q)))
                .map((c) => (
                  <details key={norm(c.name)}>
                    <summary>
                      {c.name} · {c.matches.length} matches ·{" "}
                      {c.contacts.length} contacts
                    </summary>
                    {c.site && (
                      <a href={c.site} target="_blank" rel="noreferrer">
                        Careers page ↗
                      </a>
                    )}
                    <p className="whitespace-pre-wrap">{c.research}</p>
                    {c.matches.slice(0, 4).map((m, i) => (
                      <p key={i}>
                        {m.title} · {m.location} · {m.matched.join(", ")}
                      </p>
                    ))}
                    {[...new Set(c.matches.flatMap((m) => m.inboxes))].map(
                      (email) => (
                        <p key={email}>
                          Unverified inbox from listing ·{" "}
                          <Link state={{ email }} to={link("outreach", c.name)}>
                            {email} → Review
                          </Link>
                        </p>
                      ),
                    )}
                    {c.contacts.map((x) => (
                      <p key={x._id}>
                        {x.name} {x.email} · {x.status}
                      </p>
                    ))}
                    {c.applications.map((a) => (
                      <p key={a._id}>
                        {a.role_title} · {a.status}
                      </p>
                    ))}
                    {c.events.map((e) => (
                      <p key={e._id}>
                        {e.kind} · {e.title} · {e.status}
                      </p>
                    ))}
                    <div className="actions">
                      <button onClick={() => research(c)}>Research</button>
                      <button onClick={() => session(c.name, "Referral")}>
                        + Referral
                      </button>
                      <button onClick={() => session(c.name)}>
                        + Interview
                      </button>
                      <Link to={link("jobs", c.name)}>Jobs</Link>
                      {c.site && (
                        <Link state={{ source: c.site }} to="/jobs">
                          Add to watchlist
                        </Link>
                      )}
                      <Link to={link("outreach", c.name)}>Outreach</Link>
                    </div>
                  </details>
                ))}
            </section>
          )}
        </>
      )}
      {edit && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) open(null);
          }}
        >
          <fieldset disabled={busy}>
            <header>
              <h2>{edit.target ? "Company research" : "Schedule & track"}</h2>
              <button
                onClick={() => {
                  open(null);
                  say("");
                }}
              >
                Close
              </button>
            </header>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = Object.fromEntries(new FormData(e.currentTarget));
                if (edit.target) {
                  if (!edit._id && map.get(norm(v.name))?._id) {
                    say("Company already saved. Edit it from Companies.");
                    return;
                  }
                  return save("companies", v);
                }
                save("events", {
                  ...v,
                  _id: edit._id,
                  when: new Date(v.when).toISOString(),
                  application: v.application || null,
                });
              }}
            >
              {edit.target ? (
                <>
                  <label>
                    Company
                    <input
                      required
                      name="name"
                      maxLength={180}
                      readOnly={!!edit.name}
                      defaultValue={edit.name}
                    />
                  </label>
                  <label>
                    Careers URL
                    <input
                      type="url"
                      name="site"
                      placeholder="https://"
                      defaultValue={edit.site}
                    />
                  </label>
                  <label>
                    Verified company facts
                    <textarea
                      name="research"
                      rows={5}
                      maxLength={900}
                      defaultValue={edit.research}
                    />
                  </label>
                  <p>
                    Only add facts you would include in a pitch. You can share
                    them with Gemini during drafting. Use Add to watchlist and
                    save in Jobs to enable scanning.
                  </p>
                </>
              ) : (
                <>
                  <label>
                    Type
                    <select
                      name="kind"
                      value={edit.kind}
                      onChange={(e) =>
                        open({
                          ...edit,
                          kind: e.target.value,
                          status: "Planned",
                        })
                      }
                    >
                      {kinds.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Company
                    <input
                      required
                      name="company"
                      list="names"
                      maxLength={180}
                      value={edit.company}
                      onChange={(e) =>
                        open({
                          ...edit,
                          company: e.target.value,
                          application: null,
                        })
                      }
                    />
                  </label>
                  <datalist id="names">
                    {companies.map((c) => (
                      <option key={c.name} value={c.name} />
                    ))}
                  </datalist>
                  <label>
                    Related application
                    <select
                      name="application"
                      key={norm(edit.company)}
                      defaultValue={edit.application || ""}
                    >
                      <option value="">None</option>
                      {selected?.applications.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.role_title} · {a.status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {edit.kind === "Referral"
                      ? "Referrer and role"
                      : "Round or task"}
                    <input
                      name="title"
                      required
                      maxLength={180}
                      defaultValue={edit.title}
                    />
                  </label>
                  <label>
                    Date and time · local
                    <input
                      name="when"
                      type="datetime-local"
                      required
                      defaultValue={
                        edit.when
                          ? local(new Date(edit.when))
                          : local(new Date(Date.now()+3600000))
                      }
                    />
                  </label>
                  <label>
                    Status
                    <select
                      name="status"
                      value={edit.status}
                      onChange={(e) =>
                        open({ ...edit, status: e.target.value })
                      }
                    >
                      {(edit.kind === "Referral"
                        ? [
                            "Planned",
                            "Requested",
                            "Referred",
                            "Declined",
                            "Cancelled",
                          ]
                        : ["Planned", "Completed", "Cancelled"]
                      ).map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Notes or meeting link
                    <textarea
                      name="notes"
                      maxLength={1500}
                      defaultValue={edit.notes}
                    />
                  </label>
                </>
              )}
              {error && <p role="alert">{error}</p>}
              <button className="primary">Save</button>
              {edit._id && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      confirm(
                        edit.target
                          ? "Remove saved research? Related records stay."
                          : "Delete this activity?",
                      )
                    )
                      save((edit.target ? "companies/" : "events/") + edit._id);
                  }}
                >
                  Delete {edit.target ? "research" : "activity"}
                </button>
              )}
            </form>
          </fieldset>
        </dialog>
      )}
    </div>
  );
}
