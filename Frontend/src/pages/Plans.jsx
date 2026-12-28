import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
const box = "rounded-2xl border border-gray-800 bg-gray-900 p-5 space-y-3";
const btn =
  "rounded-lg bg-emerald-400 text-gray-950 font-semibold px-3 py-2 disabled:opacity-50";
export default function Plans() {
  const [data, set] = useState(),
    [admin, users] = useState(),
    [busy, wait] = useState(false),
    [error, say] = useState("");
  async function load(page = 1, path, plan) {
    wait(true);
    say("");
    try {
      if (path) await api.post("/account/" + path, { plan });
      const r = (await api.get("/account")).data;
      set(r);
      if (r.owner)
        users({ ...(await api.get("/account/admin?page=" + page)).data, page });
    } catch {
      say("Could not confirm your plan. Refresh to check the latest status.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  return (
    <main className="text-gray-300 space-y-6 text-sm py-6">
      <header className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-white">Plans & usage</h1>
        <button disabled={busy} onClick={() => load()}>
          {busy ? "Checking…" : "Refresh"}
        </button>
      </header>
      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      {data && (
        <>
          <section className={box}>
            <h2 className="text-emerald-300 font-bold">
              {data.owner ? "Owner · " : ""}
              {data.plan} · Today
            </h2>
            {["scans", "ai"].map((k) => {
              const limit = data.plans[data.plan][k],
                used = data.usage[k] || 0;
              return (
                <div key={k}>
                  {k === "ai" && !data.ai ? (
                    "AI is off. Template drafts are available."
                  ) : (
                    <>
                      <p>
                        {k === "ai" ? "AI units" : "Job scans"} ·{" "}
                        {Math.max(limit - used, 0)} of {limit} left
                      </p>
                      <progress
                        aria-label={k}
                        className="w-full accent-emerald-400"
                        value={used}
                        max={limit}
                      />
                    </>
                  )}
                </div>
              );
            })}
            <p>
              Allowances reset at midnight IST. Each manual or scheduled scan
              checks up to 12 sources. One AI unit covers a draft for one
              contact, a fit comparison or an application answer. Attempts count
              even if generation fails.
            </p>
            <div className="flex gap-5 flex-wrap text-emerald-300">
              <Link to="/jobs">Set up job search →</Link>
              <Link to="/outreach">Upload a résumé →</Link>
              <Link to="/board">Track applications →</Link>
            </div>
          </section>
          <p>
            All plans are free during beta. Requests need owner approval. No
            payment details or automatic charges. Email sending limits stay the
            same.
          </p>
          {data.requested && (
            <p role="status">
              {data.requested} request pending ·{" "}
              <button
                className="underline"
                disabled={busy}
                onClick={() => load(1, "request", null)}
              >
                Cancel request
              </button>
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-3">
            {Object.entries(data.plans).map(([name, p]) => (
              <section className={box} key={name}>
                <h2 className="text-xl font-bold text-white">{name}</h2>
                <p>{p.scans} job scans per day</p>
                {data.ai && <p>{p.ai} AI units per day</p>}
                {name === data.plan ? (
                  <strong className="text-emerald-300">Current plan</strong>
                ) : (
                  p.scans > data.plans[data.plan].scans &&
                  !data.requested && (
                    <button
                      className={btn}
                      disabled={busy}
                      onClick={() => load(1, "request", name)}
                    >
                      Request {name}
                    </button>
                  )
                )}
              </section>
            ))}
          </div>
          {data.owner && admin && (
            <section className={box}>
              <h2 className="text-lg font-bold text-white">
                Manage access · {admin.total} members
              </h2>
              <p>
                Pending requests appear first. Changing a plan keeps existing
                data and today’s usage.
              </p>
              {admin.users.map((u) => (
                <div
                  className="border-t border-gray-700 py-3 space-y-2"
                  key={u._id}
                >
                  <p className="break-all">
                    {u.email} · {u.plan}{" "}
                    {u.requestedPlan && (
                      <b className="text-emerald-300">
                        {" "}
                        · Requested {u.requestedPlan}
                      </b>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      ...Object.keys(data.plans).filter((k) => k !== u.plan),
                      ...(u.requestedPlan ? [null] : []),
                    ].map((k) => (
                      <button
                        key={k || "deny"}
                        className={btn}
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              (k ? "Switch to " + k : "Decline request") +
                                " for " +
                                u.email +
                                "?",
                            )
                          )
                            load(admin.page, "admin/" + u._id, k);
                        }}
                      >
                        {k ? "Set " + k : "Decline"}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex gap-4">
                <button
                  disabled={busy || admin.page === 1}
                  onClick={() => load(admin.page - 1)}
                >
                  Previous
                </button>{" "}
                Page {admin.page}
                <button
                  disabled={busy || admin.page * 20 >= admin.total}
                  onClick={() => load(admin.page + 1)}
                >
                  Next
                </button>
              </div>
            </section>
          )}
          <p className="text-gray-400">Account ID · {data.id}</p>
        </>
      )}
    </main>
  );
}
