"use client";

import { useState } from "react";
import { useApi } from "@/lib/useApi";
import { JsonEditor, Msg, Table, api, useAction, when } from "./common";

/* ------------------------------------------------------------------ overview */
export function Overview() {
  const { data } = useApi<Record<string, unknown>>("/admin/overview");
  if (!data) return null;
  const nums = Object.entries(data).filter(([, v]) => typeof v === "number");
  const obj = (k: string) => Object.entries((data[k] as Record<string, number>) || {});
  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {nums.map(([k, v]) => <div key={k} className="sheet p-4"><dt className="text-xs text-ink-soft">{k.replace(/_/g, " ")}</dt><dd className="text-2xl font-bold tabular-nums">{String(v)}</dd></div>)}
      </dl>
      <div className="grid gap-8 md:grid-cols-2">
        <Table caption="verdicts" head={["Verdict (7 days)", "Count"]} rows={obj("analyses_by_verdict_7d").map(([k, v]) => [k, v])} />
        <Table caption="categories" head={["Category (7 days)", "Count"]} rows={obj("analyses_by_category_7d").map(([k, v]) => [k, v])} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ reports */
type Rep = { id: string; channel: string; language: string; auto_verdict: string; auto_category: string | null; cluster_id: string; is_duplicate: boolean; confidence: string; created_at: string };
export function Reports({ canPromote }: { canPromote: boolean }) {
  const [status, setStatus] = useState("pending");
  const list = useApi<Rep[]>(`/admin/reports?status=${status}`);
  const clusters = useApi<{ id: string; category: string; size: number; statuses: Record<string, number>; last_seen: string }[]>("/admin/clusters");
  const [open, setOpen] = useState<string | null>(null);
  const detail = useApi<{ masked_text: string; cluster: { size: number } | null; moderator_note: string | null }>(open ? `/admin/reports/${open}` : null);
  const [note, setNote] = useState("");
  const { err, ok, act } = useAction(() => { list.reload(); clusters.reload(); });
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2">{["pending", "needs_info", "verified", "rejected"].map((s) =>
        <button key={s} type="button" aria-pressed={status === s} className={`btn ${status === s ? "btn-primary" : "btn-quiet"}`} onClick={() => setStatus(s)}>{s}</button>)}</div>
      <Table caption="reports" head={["Received", "Channel", "Auto verdict", "Category", "Confidence", ""]} rows={(list.data || []).map((r) => [
        when(r.created_at), r.channel, r.auto_verdict, r.auto_category ?? "—", r.confidence + (r.is_duplicate ? " · dup" : ""),
        <button key="o" type="button" className="text-sky underline" onClick={() => { setOpen(r.id); setNote(""); }}>Review</button>])} />
      {open && detail.data && (
        <section className="sheet p-5" aria-label="Report detail">
          <p className="text-xs text-ink-soft">Masked text (viewing is audit-logged). Cluster size: {detail.data.cluster?.size ?? 1}</p>
          <blockquote className="mt-2 whitespace-pre-wrap font-serif">{detail.data.masked_text}</blockquote>
          <label htmlFor="mnote" className="lbl mt-4">Moderator note</label>
          <input id="mnote" className="field" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="mt-3 flex flex-wrap gap-2">
            {["verified", "rejected", "needs_info"].map((s) => (
              <button key={s} type="button" className={`btn ${s === "verified" ? "btn-primary" : "btn-quiet"}`}
                onClick={() => act(() => api(`/admin/reports/${open}/moderate`, { body: { status: s, note } }), `Marked ${s}`)}>{s}</button>
            ))}
          </div>
        </section>
      )}
      <section>
        <h3 className="mb-2 font-bold">Clusters</h3>
        <Table caption="clusters" head={["Category", "Size", "Statuses", "Last seen", ""]} rows={(clusters.data || []).map((c) => [
          c.category ?? "—", c.size, Object.entries(c.statuses).map(([k, v]) => `${k}:${v}`).join(" "), when(c.last_seen),
          canPromote && (c.statuses.verified ?? 0) > 0 ? <button key="p" type="button" className="text-sky underline" onClick={() => act(() => api(`/admin/clusters/${c.id}/promote`, { body: {
            title: { en: `Draft: ${c.category}`, ru: `Черновик: ${c.category}`, kk: `Жоба: ${c.category}` },
            description: { en: "Draft from verified reports. Add sources before publishing.", ru: "Черновик по проверенным жалобам. Добавьте источники до публикации.", kk: "Тексерілген хабарлардан жоба. Жарияламас бұрын дереккөз қосыңыз." } } }), "Draft threat record created (not public)")}>Promote to draft</button> : ""])} />
      </section>
      <Msg err={err} ok={ok} />
    </div>
  );
}

/* ------------------------------------------------------------------ threats & indicators */
type Threat = { id: string; verification_status: string; is_public: boolean; category: string; title: Record<string, string>; updated_at: string } & Record<string, unknown>;
export function Threats() {
  const list = useApi<Threat[]>("/admin/threats");
  const inds = useApi<{ value: string; source: string; added_at: string }[]>("/admin/indicators");
  const [edit, setEdit] = useState<Threat | null>(null);
  const [ind, setInd] = useState({ value: "", source: "" });
  const { err, ok, act } = useAction(() => { list.reload(); inds.reload(); });
  const blank = { id: `KZ-${new Date().getFullYear()}-`, category: "", title: { en: "", ru: "", kk: "" }, description: { en: "", ru: "", kk: "" },
    languages: [], channels: [], first_seen: null, last_confirmed: null, sources: [], indicators: { keywords: [], signals: [] }, recommended_actions: {}, verification_status: "draft", is_public: false };
  return (
    <div className="space-y-8">
      <p className="text-sm text-ink-soft">Public records need status source_cited or verified, at least one source (title, url, publisher, retrieved date) and a last-confirmed date. The API enforces this.</p>
      <button type="button" className="btn btn-quiet" onClick={() => setEdit(blank as unknown as Threat)}>New record</button>
      <Table caption="threats" head={["ID", "Category", "Title (en)", "Status", "Public", "Updated", ""]} rows={(list.data || []).map((t) => [
        t.id, t.category, t.title.en, t.verification_status, t.is_public ? "yes" : "no", when(t.updated_at),
        <button key="e" type="button" className="text-sky underline" onClick={() => setEdit(t)}>Edit</button>])} />
      {edit && (
        <JsonEditor key={edit.id} label={`Threat record ${edit.id}`} rows={24}
          value={Object.fromEntries(Object.entries(edit).filter(([k]) => !["updated_at", "updated_by", "id"].includes(k)))}
          onSave={(v) => {
            const id = (v as { id?: string }).id || edit.id;
            act(() => api(`/admin/threats/${id}`, { method: "PUT", body: v }), "Threat record saved");
          }} />
      )}
      <section>
        <h3 className="mb-2 font-bold">Verified malicious domains</h3>
        <p className="mb-2 text-sm text-ink-soft">Only add domains backed by verified reports or a public source. Official domains are rejected.</p>
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); act(() => api("/admin/indicators", { body: ind }), "Indicator added"); }}>
          <input aria-label="Domain" className="field max-w-60" placeholder="bad-domain.top" value={ind.value} onChange={(e) => setInd({ ...ind, value: e.target.value.toLowerCase() })} />
          <input aria-label="Evidence" className="field max-w-96" placeholder="Evidence: report ids or source URL" value={ind.source} onChange={(e) => setInd({ ...ind, source: e.target.value })} />
          <button type="submit" className="btn btn-primary">Add</button>
        </form>
        <Table caption="indicators" head={["Domain", "Evidence", "Added", ""]} rows={(inds.data || []).map((i) => [i.value, i.source, when(i.added_at),
          <button key="d" type="button" className="text-danger underline" onClick={() => act(() => api(`/admin/indicators/${i.value}`, { method: "DELETE" }), "Removed")}>Remove</button>])} />
      </section>
      <Msg err={err} ok={ok} />
    </div>
  );
}

/* ------------------------------------------------------------------ contacts */
type C = { id: string; kind: string; value: string; organization: Record<string, string>; source_url: string; retrieved_on: string; next_review_due: string; review_overdue: boolean } & Record<string, unknown>;
export function Contacts() {
  const list = useApi<C[]>("/admin/contacts");
  const [edit, setEdit] = useState<C | null>(null);
  const { err, ok, act } = useAction(() => list.reload());
  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-soft">Every contact needs a public source URL and the date it was checked. Contacts are flagged for re-verification 90 days after that date.</p>
      <Table caption="contacts" head={["ID", "Organisation", "Value", "Checked", "Review due", ""]} rows={(list.data || []).map((c) => [
        c.id, c.organization.en, c.value, c.retrieved_on, <span key="r" className={c.review_overdue ? "font-semibold text-danger" : ""}>{c.next_review_due}{c.review_overdue ? " (overdue)" : ""}</span>,
        c.kind !== "instruction" ? <button key="e" type="button" className="text-sky underline" onClick={() => setEdit(c)}>Edit</button> : "seed only"])} />
      {edit && (
        <JsonEditor key={edit.id} label={`Contact ${edit.id}`} value={{ organization: edit.organization, kind: edit.kind, value: edit.value, purpose: edit.purpose,
          categories: edit.categories, source_url: edit.source_url, source_title: edit.source_title, verified_on: edit.retrieved_on,
          verification_status: edit.verification_status, is_active: true }}
          onSave={(v) => act(() => api(`/admin/contacts/${edit.id}`, { method: "PUT", body: v }), "Contact saved")} />
      )}
      <Msg err={err} ok={ok} />
    </div>
  );
}

/* ------------------------------------------------------------------ content */
type CI = { id: string; kind: string; key: string; competency: string | null; published: boolean; version: number; translation_review: Record<string, string>; updated_at: string };
export function Content() {
  const [kind, setKind] = useState("lesson");
  const list = useApi<CI[]>(`/admin/content?kind=${kind}`);
  const [open, setOpen] = useState<string | null>(null);
  const item = useApi<{ id: string; data: unknown; published: boolean; translation_review: Record<string, string> }>(open ? `/admin/content/${open}` : null);
  const { err, ok, act } = useAction(() => { list.reload(); item.reload(); });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">{["lesson", "diagnostic", "scenario", "inbox"].map((k) =>
        <button key={k} type="button" aria-pressed={kind === k} className={`btn ${kind === k ? "btn-primary" : "btn-quiet"}`} onClick={() => { setKind(k); setOpen(null); }}>{k}</button>)}</div>
      <p className="text-sm text-ink-soft">Edits are validated (all three languages, exactly one correct option, feedback for every option). Editing text resets translation review to pending.</p>
      <Table caption="content" head={["Key", "Competency", "v", "Published", "kk review", "ru review", ""]} rows={(list.data || []).map((c) => [
        c.key, c.competency ?? "—", c.version, c.published ? "yes" : "no", c.translation_review.kk ?? "—", c.translation_review.ru ?? "—",
        <button key="o" type="button" className="text-sky underline" onClick={() => setOpen(c.id)}>Open</button>])} />
      {open && item.data && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-quiet" onClick={() => act(() => api(`/admin/content/${open}`, { method: "PATCH", body: { published: !item.data!.published } }), "Updated")}>{item.data.published ? "Unpublish" : "Publish"}</button>
            {(["kk", "ru"] as const).map((l) => (
              <button key={l} type="button" className="btn btn-quiet" onClick={() => act(() => api(`/admin/content/${open}/translation-review`, { body: { lang: l, status: "approved" } }), `${l} approved`)}>Approve {l} translation</button>
            ))}
          </div>
          <JsonEditor key={open} label="Item data" rows={28} value={item.data.data}
            onSave={(v) => act(() => api(`/admin/content/${open}`, { method: "PATCH", body: { data: v } }), "Saved new version")} />
        </section>
      )}
      <Msg err={err} ok={ok} />
    </div>
  );
}

/* ------------------------------------------------------------------ models */
export function Models() {
  const { data } = useApi<{ model: Record<string, unknown> | null; analyses: number; disagreement_rate: number | null; injection_rate: number | null;
    latency_ms: { p50: number | null; p95: number | null }; by_language: Record<string, number>; feedback: Record<string, number>;
    daily_verdicts: Record<string, Record<string, number>>; offline_benchmark: Record<string, unknown> | null; note: string }>("/admin/models");
  if (!data) return null;
  return (
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Analyses (14d)", data.analyses], ["Disagreement rate", data.disagreement_rate ?? "—"], ["Injection rate", data.injection_rate ?? "—"],
          ["Latency p50 / p95 ms", `${data.latency_ms.p50 ?? "—"} / ${data.latency_ms.p95 ?? "—"}`]].map(([k, v]) =>
          <div key={String(k)} className="sheet p-4"><dt className="text-xs text-ink-soft">{k}</dt><dd className="text-xl font-bold tabular-nums">{String(v)}</dd></div>)}
      </dl>
      <div className="grid gap-8 md:grid-cols-2">
        <Table caption="feedback" head={["User feedback", "Count"]} rows={Object.entries(data.feedback).map(([k, v]) => [k, v])} />
        <Table caption="languages" head={["Detected language", "Count"]} rows={Object.entries(data.by_language).map(([k, v]) => [k, v])} />
      </div>
      <Table caption="daily" head={["Day", "Verdicts"]} rows={Object.entries(data.daily_verdicts).map(([d, v]) => [d, Object.entries(v).map(([k, n]) => `${k}: ${n}`).join(", ")])} />
      <section><h3 className="mb-2 font-bold">Model</h3><pre className="sheet overflow-x-auto p-4 text-xs">{JSON.stringify(data.model, null, 2)}</pre></section>
      <section><h3 className="mb-2 font-bold">Offline benchmark (from ml/reports/benchmark.json)</h3><pre className="sheet max-h-96 overflow-auto p-4 text-xs">{JSON.stringify(data.offline_benchmark, null, 2)}</pre></section>
      <p className="text-sm text-ink-soft">{data.note}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ FP/FN review */
type FB = { id: string; label: string; comment: string | null; has_text: boolean; analysis: { verdict: string; category: string | null; signals: string[]; language: string; ml_score: number | null }; created_at: string };
export function Feedback() {
  const [label, setLabel] = useState("");
  const list = useApi<FB[]>(`/admin/feedback${label ? `?label=${label}` : ""}`);
  const [open, setOpen] = useState<string | null>(null);
  const det = useApi<{ masked_text: string | null; comment: string | null }>(open ? `/admin/feedback/${open}` : null);
  const { err, ok, act } = useAction(() => { list.reload(); setOpen(null); });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">{["", "false_positive", "false_negative", "unsure", "correct"].map((l) =>
        <button key={l || "all"} type="button" aria-pressed={label === l} className={`btn ${label === l ? "btn-primary" : "btn-quiet"}`} onClick={() => setLabel(l)}>{l || "all open"}</button>)}</div>
      <Table caption="feedback" head={["Received", "User says", "Verdict", "Signals", "Lang", "Text shared", ""]} rows={(list.data || []).map((f) => [
        when(f.created_at), f.label, f.analysis.verdict, f.analysis.signals.join(", "), f.analysis.language, f.has_text ? "yes" : "no",
        <button key="o" type="button" className="text-sky underline" onClick={() => setOpen(f.id)}>Review</button>])} />
      {open && det.data && (
        <section className="sheet space-y-3 p-5">
          {det.data.masked_text ? <blockquote className="whitespace-pre-wrap font-serif">{det.data.masked_text}</blockquote> : <p className="text-sm text-ink-soft">User did not share text.</p>}
          {det.data.comment && <p className="text-sm">Comment: {det.data.comment}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-quiet" onClick={() => act(() => api(`/admin/feedback/${open}/review`, { body: { review_status: "reviewed" } }), "Marked reviewed")}>Mark reviewed</button>
            {det.data.masked_text && <button type="button" className="btn btn-primary" onClick={() => act(() => api(`/admin/feedback/${open}/review`, { body: { review_status: "added_to_dataset" } }), "Added to annotation queue")}>Send to dataset</button>}
          </div>
        </section>
      )}
      <Msg err={err} ok={ok} />
    </div>
  );
}

/* ------------------------------------------------------------------ dataset */
type S = { id: string; language: string; source: string; status: string; annotations: number; my_label: string | null; final_label: string | null; masked_text: string };
export function Dataset({ canManage }: { canManage: boolean }) {
  const [status, setStatus] = useState("needs_annotation");
  const list = useApi<S[]>(`/admin/dataset?status=${status}`);
  const agr = useApi<{ pairs: number; cohen_kappa: number | null; raw_agreement: number | null; status_counts: Record<string, number> }>("/admin/dataset/agreement");
  const { err, ok, act } = useAction(() => { list.reload(); agr.reload(); });
  return (
    <div className="space-y-6">
      {agr.data && <p className="text-sm">Double-annotated pairs: <strong>{agr.data.pairs}</strong> · Cohen’s κ: <strong>{agr.data.cohen_kappa ?? "—"}</strong> · raw agreement: <strong>{agr.data.raw_agreement ?? "—"}</strong> · {Object.entries(agr.data.status_counts).map(([k, v]) => `${k}: ${v}`).join(", ")}</p>}
      <p className="text-sm text-ink-soft">Blind double annotation: you can’t see the other annotator’s label. Two matching labels accept a sample; a mismatch marks it disputed for an analyst to resolve. Guidelines: docs/ANNOTATION_GUIDELINES.md.</p>
      <div className="flex flex-wrap gap-2">{["needs_annotation", "needs_second", "disputed", "accepted", "rejected"].map((s) =>
        <button key={s} type="button" aria-pressed={status === s} className={`btn ${status === s ? "btn-primary" : "btn-quiet"}`} onClick={() => setStatus(s)}>{s}</button>)}</div>
      <ul className="space-y-3">
        {(list.data || []).map((s) => (
          <li key={s.id} className="sheet p-4">
            <p className="text-xs text-ink-soft">{s.language} · {s.source} · annotations: {s.annotations}{s.my_label ? ` · your label: ${s.my_label}` : ""}{s.final_label ? ` · final: ${s.final_label}` : ""}</p>
            <blockquote className="mt-1 whitespace-pre-wrap font-serif">{s.masked_text}</blockquote>
            <div className="mt-3 flex flex-wrap gap-2">
              {!s.my_label && s.status !== "accepted" && ["scam", "legit", "unclear"].map((l) => (
                <button key={l} type="button" className="btn btn-quiet" onClick={() => act(() => api(`/admin/dataset/${s.id}/annotate`, { body: { label: l } }), "Annotation saved")}>{l}</button>
              ))}
              {canManage && s.status === "disputed" && ["scam", "legit"].map((l) => (
                <button key={l} type="button" className="btn btn-primary" onClick={() => act(() => api(`/admin/dataset/${s.id}/resolve`, { body: { final_label: l } }), "Resolved")}>Resolve as {l}</button>
              ))}
              {canManage && !["accepted", "rejected"].includes(s.status) && (
                <button type="button" className="btn btn-quiet" onClick={() => act(() => api(`/admin/dataset/${s.id}/resolve`, { body: { final_label: null, reject: true } }), "Rejected")}>Reject sample</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {list.data && list.data.length === 0 && <p className="text-sm text-ink-soft">No samples with status “{status}”.</p>}
      <Msg err={err} ok={ok} />
    </div>
  );
}

/* ------------------------------------------------------------------ language quality */
export function Language() {
  const { data } = useApi<{ languages: Record<string, { analyses: number; feedback: Record<string, number> }>; content_translation_review: Record<string, number> }>("/admin/language-quality");
  if (!data) return null;
  return (
    <div className="space-y-8">
      <Table caption="per language" head={["Language", "Analyses (30d)", "False positive reports", "False negative reports"]} rows={Object.entries(data.languages).map(([l, v]) => [
        l, v.analyses, v.feedback.false_positive ?? 0, v.feedback.false_negative ?? 0])} />
      <Table caption="translation review" head={["Content translation status", "Items"]} rows={Object.entries(data.content_translation_review).map(([k, v]) => [k, v])} />
    </div>
  );
}

/* ------------------------------------------------------------------ users, audit, security */
type U = { id: string; email: string; display_name: string; role: string; is_active: boolean; created_at: string; last_login_at: string | null };
export function Users() {
  const [q, setQ] = useState("");
  const list = useApi<U[]>(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  const { err, ok, act } = useAction(() => list.reload());
  return (
    <div className="space-y-4">
      <input aria-label="Search users" className="field max-w-sm" placeholder="Search email or name" value={q} onChange={(e) => setQ(e.target.value)} />
      <Table caption="users" head={["Email", "Name", "Role", "Active", "Last login", ""]} rows={(list.data || []).map((u) => [
        u.email, u.display_name,
        <select key="r" aria-label={`Role for ${u.email}`} className="rounded border border-line bg-felt px-2 py-1" value={u.role}
          onChange={(e) => act(() => api(`/admin/users/${u.id}`, { method: "PATCH", body: { role: e.target.value } }), "Role changed (logged)")}>
          {["user", "moderator", "content_editor", "analyst", "admin"].map((r) => <option key={r}>{r}</option>)}</select>,
        u.is_active ? "yes" : "no", when(u.last_login_at),
        <button key="a" type="button" className="text-sky underline" onClick={() => act(() => api(`/admin/users/${u.id}`, { method: "PATCH", body: { is_active: !u.is_active } }), "Updated")}>{u.is_active ? "Deactivate" : "Activate"}</button>])} />
      <Msg err={err} ok={ok} />
    </div>
  );
}

export function Audit() {
  const { data } = useApi<{ actor_id: string | null; action: string; target_type: string | null; target_id: string | null; details: unknown; created_at: string }[]>("/admin/audit");
  return <Table caption="audit" head={["When", "Actor", "Action", "Target", "Details"]} rows={(data || []).map((a) => [
    when(a.created_at), a.actor_id?.slice(0, 8) ?? "—", a.action, `${a.target_type ?? ""} ${a.target_id?.slice(0, 12) ?? ""}`, <code key="d" className="text-xs">{JSON.stringify(a.details)}</code>])} />;
}

export function Security() {
  const { data } = useApi<{ counts_7d: Record<string, number>; events: { kind: string; severity: string; user_id: string | null; details: unknown; created_at: string }[] }>("/admin/security");
  if (!data) return null;
  return (
    <div className="space-y-6">
      <p className="text-sm">Last 7 days: {Object.entries(data.counts_7d).map(([k, v]) => `${k}: ${v}`).join(" · ") || "no events"}</p>
      <Table caption="security events" head={["When", "Kind", "Severity", "User", "Details"]} rows={data.events.map((e) => [
        when(e.created_at), e.kind, <span key="s" className={e.severity !== "info" ? "font-semibold text-danger" : ""}>{e.severity}</span>, e.user_id?.slice(0, 8) ?? "—", <code key="d" className="text-xs">{JSON.stringify(e.details)}</code>])} />
    </div>
  );
}
