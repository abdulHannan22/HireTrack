import { useState } from "react";
import api from "../api/axios";
export default function ImportSources({ onAdd }) {
  const [text, set] = useState(""),
    [preview, show] = useState(null),
    [note, tell] = useState(""),
    [busy, wait] = useState(false);
  async function inspect(file) {
    wait(true);
    show(null);
    tell("");
    try {
      if (file?.size > 2097152) throw Error("Choose a file up to 2 MiB.");
      let payload = { text };
      if (file) {
        if (/\.xlsx$/i.test(file.name)) {
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(Error("Unable to read file."));
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(file);
          });
          payload = { xlsx: data.split(",")[1] };
        } else payload = { text: await file.text() };
      }
      const r = await api.post("/outreach/jobs/import", payload);
      show(r.data);
    } catch (e) {
      tell(e.response?.data?.message || e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <h2>Import companies and job sites</h2>
      <p>
        Use a CSV or Excel sheet with Company Name and Career Link columns. For
        Notion, export CSV or paste table rows. Use public careers pages only.
        Private links and access tokens should stay out of this list.
      </p>
      <div className="panels">
        <label>
          File · up to 2 MiB
          <input
            type="file"
            disabled={busy}
            accept=".csv,.xlsx,.tsv,.txt"
            onChange={(e) => {
              const file = e.target.files[0];
              if (file) inspect(file);
              e.target.value = "";
            }}
          />
        </label>
        <label>
          Paste company names, board IDs or URLs
          <textarea
            rows={4}
            placeholder={"HireDoor\nRezifi\nhttps://example.org/careers"}
            value={text}
            onChange={(e) => {
              set(e.target.value);
              show(null);
            }}
          />
        </label>
      </div>
      <div className="actions">
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => inspect()}
        >
          Preview pasted list
        </button>
        <button
          type="button"
          onClick={() => {
            set(
              "https://hiredoor.in/jobs/freshers\nhttps://rezifi.com/careers",
            );
            show(null);
          }}
        >
          Use HireDoor + Rezifi
        </button>
      </div>
      <p role="status">{busy ? "Reading sources…" : note}</p>
      {preview && (
        <>
          <details>
            <summary>
              {preview.boards.length} unique sources ·{" "}
              {preview.unresolved.length} need a link
            </summary>
            <p>
              Check each domain. Importing a URL does not confirm the site
              supports scanning.
            </p>
            {preview.unresolved.length > 0 && (
              <p>
                Supply the official career URL for{" "}
                {preview.unresolved.join(", ")}
              </p>
            )}
            <div className="max-h-56 overflow-y-auto">
              {preview.boards.map((x) => (
                <p key={x}>{x}</p>
              ))}
            </div>
          </details>
          <button
            className="primary"
            type="button"
            disabled={!preview.boards.length}
            onClick={() => {
              const result = onAdd(preview.boards);
              tell(result);
              show(null);
            }}
          >
            Add to watchlist
          </button>
        </>
      )}
    </section>
  );
}
