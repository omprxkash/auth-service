import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { authFetch } from "../auth/flow.js";
import { authConfig } from "../auth/config.js";
import { getScope } from "../auth/store.js";

interface Note {
  id: string;
  title: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export function NotesPage() {
  const { t, i18n } = useTranslation();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);

  const canWrite = getScope().split(" ").includes("notes:write");
  const dateFormatter = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  async function load() {
    try {
      const res = await authFetch(`${authConfig.resourceBase}/notes`);
      if (!res.ok) throw new Error(`status_${res.status}`);
      setNotes((await res.json()) as Note[]);
    } catch {
      setError(t("error_generic"));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    try {
      const res = await authFetch(`${authConfig.resourceBase}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body }),
      });
      if (!res.ok) throw new Error(`status_${res.status}`);
      setTitle("");
      setBody("");
      void load();
    } catch {
      setError(t("error_generic"));
    }
  }

  async function onDelete(id: string) {
    await authFetch(`${authConfig.resourceBase}/notes/${id}`, { method: "DELETE" });
    void load();
  }

  return (
    <section>
      <h2>{t("notes_heading")}</h2>

      {!canWrite && (
        <p role="status" className="muted">
          {t("read_only_warning", { scope: getScope() || "—" })}
        </p>
      )}

      {canWrite && (
        <form className="new-note" onSubmit={onCreate} aria-label={t("create_note")}>
          <label>
            {t("title_label")}
            <input
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoComplete="off"
            />
          </label>
          <label>
            {t("body_label")}
            <textarea value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          <button type="submit" className="primary">
            {t("create_note")}
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {notes === null ? (
        <p aria-live="polite">{t("loading")}</p>
      ) : notes.length === 0 ? (
        <p>{t("no_notes")}</p>
      ) : (
        <ul className="note-list">
          {notes.map((n) => (
            <li key={n.id}>
              <h3>{n.title}</h3>
              <p>{n.body}</p>
              <time dateTime={n.created_at}>
                {t("created_at", { when: dateFormatter.format(new Date(n.created_at)) })}
              </time>
              {canWrite && (
                <div className="toolbar" style={{ marginBlockStart: "0.5rem" }}>
                  <button onClick={() => void onDelete(n.id)} aria-label={`${t("delete")}: ${n.title}`}>
                    {t("delete")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
