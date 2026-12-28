import { useState } from "react";
export function Settings({ account, submit, post }) {
  const p = account?.prefs || {};
  return (
    <details>
      <summary>Delivery settings</summary>
      <p>
        Monday through Friday, India time. The end hour is exclusive. Changes
        apply to future reservations. The daily cap includes reminders.
      </p>
      <form
        key={JSON.stringify(p)}
        onSubmit={submit((v) =>
          post("/settings", { ...v, background: v.background === "on" }),
        )}
      >
        {[
          ["daily", "Daily limit", 1, 100, 10],
          ["interval", "Seconds between sends", 30, 86400, 1800],
          ["start", "Start hour · IST", 0, 23, 10],
          ["end", "End hour · IST", 1, 24, 16],
          ["days", "Follow-up delay in days", 1, 28, 7],
        ].map(([name, label, min, max, value]) => (
          <label key={name}>
            {label}
            <input
              required
              type="number"
              name={name}
              min={min}
              max={max}
              defaultValue={p[name] ?? value}
            />
          </label>
        ))}
        <label>
          <input
            name="background"
            type="checkbox"
            defaultChecked={p.background}
          />{" "}
          Process approved mail at this interval while the server is awake.
          Scheduled checks continue during sleep.
        </label>
        <button>Save settings</button>
      </form>
    </details>
  );
}
export function Templates({ account, run, post }) {
  const templates = account?.templates || [];
  const [name, setName] = useState("");
  return (
    <div>
      <label>
        Saved email
        <select
          value={name}
          onChange={(e) => {
            const form = e.currentTarget.form;
            const item =
              templates.find((t) => t.name === e.target.value) ||
              account.coreEmail;
            setName(e.target.value);
            if (item)
              for (const k of ["role", "subject", "pitch", "signature"])
                form.elements.namedItem(k).value = item[k];
          }}
        >
          <option value="">Default core email</option>
          {templates.map((t) => (
            <option key={t.name}>{t.name}</option>
          ))}
        </select>
      </label>
      <div className="actions">
        <button
          type="button"
          onClick={(e) => {
            const v = Object.fromEntries(new FormData(e.currentTarget.form));
            const label = prompt(
              "Save current subject, role, body and signature as",
              name,
            )?.trim();
            if (
              !label ||
              (templates.some((t) => t.name === label) &&
                !confirm("Replace " + label + "?"))
            )
              return;
            run(async () => {
              const result = await post("/templates", { ...v, name: label });
              setName(label);
              return result;
            }, true);
          }}
        >
          Save as template
        </button>
        {name && (
          <button
            type="button"
            onClick={() =>
              confirm("Remove saved template?") &&
              run(async () => {
                await post("/templates", { name, remove: true });
                setName("");
              }, true)
            }
          >
            Remove template
          </button>
        )}
      </div>
    </div>
  );
}
export function ContactTools({ x, submit, post, run, account }) {
  const send = (path) => run(() => post(path, { id: x._id }));
  return (
    <>
      {x.status === "queued" && (
        <p>
          Eligible from {new Date(x.due).toLocaleString()} ·{" "}
          {account?.holds?.includes(x.campaign)
            ? "Campaign paused"
            : "Subject to delivery settings"}
        </p>
      )}
      {["new", "draft"].includes(x.status) && (
        <details>
          <summary>Edit contact</summary>
          <form
            onSubmit={submit((v) => {
              if (
                x.status === "draft" &&
                !confirm("Editing clears this draft. Continue?")
              )
                return;
              return post("/edit-contact", { ...v, id: x._id });
            })}
          >
            {[
              "email",
              "company",
              "name",
              "location",
              "role",
              "note",
              "source",
            ].map((k) => (
              <label key={k}>
                {k}
                <input
                  name={k}
                  type={k === "email" ? "email" : "text"}
                  defaultValue={k === "role" ? x.originalRole : x[k]}
                  required={k === "email"}
                />
              </label>
            ))}
            <button>Save contact</button>
          </form>
          <div className="actions">
            <button onClick={() => send("/mx")}>Check email domain</button>
            <button
              onClick={() =>
                confirm("Delete this unsent contact?") &&
                run(() => post("/remove", { ids: [x._id] }))
              }
            >
              Delete
            </button>
          </div>
        </details>
      )}
      {x.status === "draft" && account?.sender && (
        <button
          onClick={() =>
            confirm(
              "Send saved draft and PDF now to your own account " +
                account.sender +
                "?",
            ) && send("/test-email")
          }
        >
          Send preview to myself
        </button>
      )}
    </>
  );
}
export function Jobs({ submit, post }) {
  const [jobs, setJobs] = useState(null);
  const [search, set] = useState("");
  const [place, loc] = useState("");
  const [early, toggle] = useState(true);
  const matches = jobs?.filter(
    (j) =>
      j.title.toLowerCase().includes(search.toLowerCase()) &&
      j.location.toLowerCase().includes(place.toLowerCase()) &&
      (!early ||
        /intern|graduate|fresher|entry.level|junior|associate|university|campus|engineer I\b/i.test(
          j.title,
        )),
  );
  return (
    <details>
      <summary>Find openings</summary>
      <p>
        Use a public Greenhouse board token from an employer’s careers URL.
        Check eligibility on the original posting.
      </p>
      <form
        onSubmit={submit(async (v) => setJobs((await post("/boards", v)).jobs))}
      >
        <input name="token" placeholder="Board token" required />
        <button>Load jobs</button>
      </form>
      {jobs && (
        <>
          <input placeholder="Role" onChange={(e) => set(e.target.value)} />
          <input placeholder="Location" onChange={(e) => loc(e.target.value)} />
          <label>
            <input
              type="checkbox"
              checked={early}
              onChange={() => toggle(!early)}
            />{" "}
            Early career titles
          </label>
          <p>{matches.length} matches</p>
          {matches.map((j) => (
            <article key={j.url}>
              <a target="_blank" rel="noreferrer" href={j.url}>
                {j.title}
              </a>
              <p>{j.location}</p>
            </article>
          ))}
        </>
      )}
    </details>
  );
}
export function ResumeText() {
  const [status, set] = useState("");
  return (
    <div>
      <label>
        Use résumé text locally
        <input
          type="file"
          accept=".pdf"
          onChange={async (e) => {
            const form = e.target.form,
              file = e.target.files[0];
            if (!file) return;
            if (file.size > 2097152) return set("Use a PDF up to 2 MiB.");
            if (
              form.elements.pitch.value &&
              !confirm("Replace the current pitch with extracted text?")
            )
              return;
            set("Reading PDF…");
            let pdf;
            try {
              const lib = await import("pdfjs-dist");
              lib.GlobalWorkerOptions.workerSrc = (
                await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
              ).default;
              pdf = await lib.getDocument({
                data: await file.arrayBuffer(),
                isEvalSupported: false,
              }).promise;
              let text = "";
              for (let i = 1; i <= Math.min(3, pdf.numPages); i++) {
                const page = await pdf.getPage(i);
                text +=
                  (await page.getTextContent()).items
                    .map((x) => x.str)
                    .join(" ") + " ";
              }
              text = text.trim().replace(/\s+/g, " ");
              if (!text) throw Error();
              const field = form.elements.pitch;
              field.value = text.slice(0, field.maxLength);
              set(
                "Review the extracted text and remove private details before drafting or sharing with Gemini." +
                  (text.length > field.maxLength ? " Text truncated." : ""),
              );
            } catch {
              set("Could not read text. Paste your skills manually.");
            } finally {
              await pdf?.destroy();
            }
          }}
        />
      </label>
      <p>{status}</p>
    </div>
  );
}
export function Analytics({ leads, files }) {
  const [by, set] = useState("campaign");
  const counts = new Map();
  for (const x of leads) {
    const label =
      (by === "week"
        ? x.sent &&
          new Date(
            Math.floor((Date.parse(x.sent) + 345600000) / 604800000) *
              604800000 -
              345600000,
          )
            .toISOString()
            .slice(0, 10)
        : by === "day"
          ? x.sent &&
            new Date(x.sent).toLocaleDateString("en-IN", {
              timeZone: "Asia/Kolkata",
            })
          : by === "resume"
            ? files.find((f) => f._id === x.cv)?.label
            : x[by]) || "Unassigned";
    const v = counts.get(label) || [0, 0, 0, 0, 0];
    if (x.sent) v[0]++;
    if (x.replied) v[1]++;
    if (x.followed) v[2]++;
    if (x.status === "bounced") v[3]++;
    if (x.status === "uncertain") v[4]++;
    counts.set(label, v);
  }
  return (
    <details>
      <summary>Outreach analytics</summary>
      <select
        aria-label="Group results"
        value={by}
        onChange={(e) => set(e.target.value)}
      >
        {[
          "campaign",
          "company",
          "location",
          "resume",
          "draftSource",
          "subject",
          "replyLabel",
          "week",
          "day",
        ].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {[...counts].map(
        ([label, [sent, replies, follow, bounce, uncertain]]) => (
          <article key={label}>
            <strong>{label}</strong>
            <p>
              {sent} sent · {replies} replies · {follow} reminders · {bounce}{" "}
              possible bounces · {uncertain} uncertain
            </p>
            <progress max={sent || 1} value={replies} />
            <span>
              {" "}
              {sent ? Math.round((replies * 100) / sent) + "% replied" : "—"}
            </span>
          </article>
        ),
      )}
    </details>
  );
}
export function exportRows(rows) {
  const keys = [
    "email",
    "name",
    "company",
    "location",
    "role",
    "status",
    "campaign",
    "due",
    "sent",
    "replied",
    "followed",
    "source",
  ];
  const escape = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^(?=\s*[=+@-])/, "'")
      .replaceAll('"', '""') +
    '"';
  const csv = [
    keys.join(","),
    ...rows.map((x) => keys.map((k) => escape(x[k])).join(",")),
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "HireTrack-outreach.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
