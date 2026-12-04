"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api";

export function useAction(onDone?: () => void) {
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  async function act(fn: () => Promise<unknown>, okMsg = "Saved") {
    setErr(null); setOk(null);
    try { await fn(); setOk(okMsg); onDone?.(); }
    catch (e) {
      if (e instanceof ApiError) {
        const d = e.data as { errors?: { loc: unknown[]; msg: string }[] } | undefined;
        setErr(d?.errors ? d.errors.map((x) => `${(x.loc || []).join(".")}: ${x.msg}`).join("; ") : e.code);
      } else setErr("Unexpected error");
    }
  }
  return { err, ok, act };
}

export function Msg({ err, ok }: { err: string | null; ok: string | null }) {
  if (err) return <p role="alert" className="mt-2 break-words text-sm text-danger">{err}</p>;
  if (ok) return <p role="status" className="mt-2 text-sm text-clear">{ok}</p>;
  return null;
}

export function JsonEditor({ value, onSave, label, rows = 16 }: { value: unknown; onSave: (v: unknown) => void; label: string; rows?: number }) {
  const [text, setText] = useState(() => JSON.stringify(value, null, 2));
  const [bad, setBad] = useState<string | null>(null);
  return (
    <div>
      <label className="lbl" htmlFor={`je-${label}`}>{label}</label>
      <textarea id={`je-${label}`} rows={rows} spellCheck={false} className="field font-mono text-xs leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" className="btn btn-primary mt-2" onClick={() => {
        try { setBad(null); onSave(JSON.parse(text)); } catch { setBad("Invalid JSON"); }
      }}>Save</button>
      {bad && <p role="alert" className="mt-2 text-sm text-danger">{bad}</p>}
    </div>
  );
}

export function Table({ head, rows, caption }: { head: string[]; rows: React.ReactNode[][]; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="border-b border-line text-left text-ink-soft">{head.map((h) => <th key={h} scope="col" className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.length === 0 && <tr><td colSpan={head.length} className="py-4 text-ink-soft">Nothing here yet.</td></tr>}{rows.map((r, i) => <tr key={i} className="border-b border-line align-top">{r.map((c, j) => <td key={j} className="py-2 pr-4">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export const when = (iso?: string | null) => (iso ? iso.replace("T", " ").slice(0, 16) : "—");
export { api };
