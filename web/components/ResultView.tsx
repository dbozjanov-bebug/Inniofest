"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { AnalysisResult, Verdict } from "@/lib/types";
import { AnnotatedMessage } from "./AnnotatedMessage";
import { ErrorNote, fmtDate } from "./ui";

export const TONE: Record<Verdict, { bar: string; soft: string; text: string }> = {
  DANGEROUS: { bar: "bg-danger-fill", soft: "bg-danger-soft", text: "text-danger" },
  SUSPICIOUS: { bar: "bg-caution-fill", soft: "bg-caution-soft", text: "text-caution" },
  INSUFFICIENT_INFORMATION: { bar: "bg-unknown", soft: "bg-unknown-soft", text: "text-unknown" },
  NO_OBVIOUS_THREAT_INDICATORS: { bar: "bg-clear-fill", soft: "bg-clear-soft", text: "text-clear" },
};

export function VerdictIcon({ v }: { v: Verdict }) {
  const common = { width: 28, height: 28, viewBox: "0 0 28 28", "aria-hidden": true, fill: "none", stroke: "currentColor", strokeWidth: 2.6 } as const;
  if (v === "DANGEROUS") return <svg {...common}><path d="M14 3 26 24H2Z" strokeLinejoin="round" /><path d="M14 11v6M14 20v1" /></svg>;
  if (v === "SUSPICIOUS") return <svg {...common}><circle cx="14" cy="14" r="11" /><path d="M14 8v8M14 19v1" /></svg>;
  if (v === "INSUFFICIENT_INFORMATION") return <svg {...common}><circle cx="14" cy="14" r="11" /><path d="M10.5 11a3.5 3.5 0 1 1 4.5 3.3c-.7.3-1 .8-1 1.5V17M14 20v1" /></svg>;
  return <svg {...common}><circle cx="14" cy="14" r="11" /><path d="m9 14.5 3.3 3.2L19 10.5" /></svg>;
}

export function ResultView({ r, onReset }: { r: AnalysisResult; onReset?: () => void }) {
  const { t, pick, lang, user } = useApp();
  const [active, setActive] = useState<number | null>(null);
  const tone = TONE[r.verdict];
  const reasons = r.reasons;
  const marked = reasons.filter((x) => x.spans.length);
  const showText = r.source !== "url" && r.text.trim().length > 0;

  return (
    <article aria-labelledby="verdict-title" className="space-y-8">
      {/* verdict band */}
      <section className={`relative overflow-hidden rounded-[var(--radius-sheet)] ${tone.soft}`}>
        <div className={`absolute inset-y-0 left-0 w-2 ${tone.bar}`} />
        <div className="py-6 pl-8 pr-6">
          <div className={`flex items-center gap-3 ${tone.text}`}>
            <VerdictIcon v={r.verdict} />
            <h2 id="verdict-title" className="text-xl font-bold lg:text-2xl">{r.verdict_label}</h2>
          </div>
          {r.category_label && r.verdict !== "NO_OBVIOUS_THREAT_INDICATORS" && (
            <p className="mt-2 text-lg font-medium">{r.category_label}</p>
          )}
          {r.verdict === "NO_OBVIOUS_THREAT_INDICATORS" && <p className="mt-2 prose-measure">{t("result.none")}</p>}
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-ink-soft">{t("result.confidence")}</dt>
              <dd className="font-medium">{r.uncertainty.text}</dd>
            </div>
            <div>
              <dt className="text-ink-soft">{t("result.index")}</dt>
              <dd className="font-medium">{r.risk_index}/100 <span className="font-normal text-ink-soft">— {t("result.index.note")}</span></dd>
            </div>
          </dl>
          {r.uncertainty.notes.filter((n) => n.id !== "not_probability").length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-ink-soft">
              {r.uncertainty.notes.filter((n) => n.id !== "not_probability").map((n) => <li key={n.id}>{n.text}</li>)}
            </ul>
          )}
        </div>
      </section>

      {r.ocr && r.source === "image" && (r.ocr.low_confidence) && (
        <p className="rounded-[var(--radius-field)] bg-mark-soft px-4 py-3 text-sm">{t("result.ocr.low")}</p>
      )}

      {/* annotated evidence */}
      {(showText || reasons.length > 0) && (
        <section aria-labelledby="why-title" className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10">
          {showText && (
            <div className="sheet self-start p-5 lg:p-7">
              {r.source === "image" && <p className="mb-3 text-sm text-ink-soft">{t("result.ocr")}</p>}
              <AnnotatedMessage text={r.text} reasons={reasons} active={active} onActivate={setActive} />
            </div>
          )}
          {reasons.length > 0 && (
            <div className={showText ? "" : "lg:col-span-2"}>
              <h3 id="why-title" className="mb-3 text-lg font-bold">{t("result.why")}</h3>
              <ol className="space-y-4">
                {reasons.map((x, i) => (
                  <li key={x.signal + i} className="grid grid-cols-[1.75rem_1fr] gap-x-2"
                    onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
                    <span aria-hidden="true" className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${x.spans.length ? "bg-mark text-ink" : "bg-line text-ink-soft"}`}>{i + 1}</span>
                    <div>
                      <p className="font-semibold">{x.title}{x.critical && <span className="sr-only"> (critical)</span>}</p>
                      <p className="text-sm text-ink-soft">{x.why}</p>
                      {x.spans.length > 0 && (
                        <p className="mt-1 text-sm">
                          {x.spans.slice(0, 3).map((s, j) => <q key={j} className="mr-2">{s.text}</q>)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {marked.length === 0 && null}
            </div>
          )}
        </section>
      )}

      {r.manipulation_patterns.length > 0 && (
        <section aria-labelledby="tactics-title">
          <h3 id="tactics-title" className="mb-2 font-bold">{t("result.tactics")}</h3>
          <ul className="flex flex-wrap gap-2">
            {r.manipulation_patterns.map((m) => (
              <li key={m.id} className="rounded-full border border-line bg-felt px-3 py-1 text-sm">{m.label}</li>
            ))}
          </ul>
        </section>
      )}

      {r.urls.length > 0 && (
        <section aria-labelledby="links-title">
          <h3 id="links-title" className="font-bold">{t("result.links")}</h3>
          <p className="mb-3 text-sm text-ink-soft">{t("result.links.note")}</p>
          <ul className="space-y-3">
            {r.urls.map((u, i) => (
              <li key={i} className="sheet p-4">
                <p className="break-all text-[1.05rem]" translate="no">{u.defanged}</p>
                <p className="mt-2 text-sm">
                  {u.is_official ? (
                    <span className="text-clear">{t("result.official")} {u.official_organization}</span>
                  ) : (
                    <>{t("result.owner")}: <strong className="break-all">{u.registrable_domain || u.host_unicode}</strong></>
                  )}
                </p>
                {u.signals.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
                    {u.signals.map((s) => <li key={s.id}>{s.label}{s.detail ? ` (${s.detail})` : ""}</li>)}
                  </ul>
                )}
                {u.live && (
                  <div className="mt-3 border-t border-line pt-3 text-sm">
                    <p className="font-semibold">{t("result.live")}</p>
                    {u.live.ok ? (
                      <dl className="mt-1 space-y-0.5">
                        {u.live.final_url && <div><dt className="inline text-ink-soft">{t("result.live.final")}: </dt><dd className="inline break-all">{u.live.final_url.replace(/^http/, "hxxp").replace(/\./g, "[.]")}</dd></div>}
                        {u.live.title && <div><dt className="inline text-ink-soft">{t("result.live.title")}: </dt><dd className="inline">{u.live.title}</dd></div>}
                      </dl>
                    ) : <p className="text-ink-soft">{t("result.live.unavailable")}</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.actions.length > 0 && (
        <section aria-labelledby="do-title" className="sheet p-5 lg:p-7">
          <h3 id="do-title" className="mb-3 text-lg font-bold">{t("result.do")}</h3>
          <ol className="list-decimal space-y-2 pl-5 prose-measure marker:font-bold">
            {r.actions.map((a, i) => <li key={i}>{a}</li>)}
          </ol>
          {r.contacts.length > 0 && (
            <div className="mt-6 border-t border-line pt-4">
              <h4 className="mb-2 font-semibold">{t("result.contacts")}</h4>
              <ContactList contacts={r.contacts} />
            </div>
          )}
        </section>
      )}

      {r.threat_matches.length > 0 && (
        <section aria-labelledby="known-title">
          <h3 id="known-title" className="mb-2 font-bold">{t("result.known")}</h3>
          <ul className="space-y-2">
            {r.threat_matches.map((m) => (
              <li key={m.id} className="sheet p-4">
                <Link href={`/app/radar#${m.id}`} className="font-semibold underline decoration-line underline-offset-4 hover:decoration-ink">{pick(m.title)}</Link>
                <p className="mt-1 text-xs text-ink-faint">{m.id} · {t(`radar.status.${m.verification_status}` as never) || m.verification_status}{m.sources[0] ? ` · ${m.sources[0].publisher}` : ""}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        {r.academy.competency && (
          <Link href={`/app/academy?competency=${r.academy.competency}`} className="btn btn-primary">{t("result.learn")}</Link>
        )}
        {onReset && <button type="button" onClick={onReset} className="btn btn-quiet">{t("result.again")}</button>}
      </div>

      <Feedback r={r} />
      {(r.verdict === "DANGEROUS" || r.verdict === "SUSPICIOUS") && r.source !== "url" && <ReportBox r={r} signedIn={!!user} />}
    </article>
  );
}

function Feedback({ r }: { r: AnalysisResult }) {
  const { t } = useApp();
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send(label: string) {
    try {
      await api(`/analyses/${r.analysis_id}/feedback`, { body: { label } });
      setSent(true);
    } catch (e) {
      setErr(errText(t, e instanceof ApiError ? e.code : "generic"));
    }
  }
  return (
    <section aria-labelledby="fb-title" className="border-t border-line pt-6">
      <h3 id="fb-title" className="mb-3 font-semibold">{t("result.feedback")}</h3>
      {sent ? <p role="status" className="text-sm text-clear">{t("result.fb.thanks")}</p> : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-quiet" onClick={() => send("correct")}>{t("result.fb.correct")}</button>
          <button type="button" className="btn btn-quiet" onClick={() => send("false_positive")}>{t("result.fb.fp")}</button>
          <button type="button" className="btn btn-quiet" onClick={() => send("false_negative")}>{t("result.fb.fn")}</button>
        </div>
      )}
      <ErrorNote text={err} />
    </section>
  );
}

function ReportBox({ r, signedIn }: { r: AnalysisResult; signedIn: boolean }) {
  const { t } = useApp();
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    setErr(null);
    try {
      await api("/reports", { body: { text: r.text, channel: "other", consent: true } });
      setDone(true);
    } catch (e) {
      setErr(errText(t, e instanceof ApiError ? e.code : "generic"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="rep-title" className="sheet p-5">
      <h3 id="rep-title" className="font-semibold">{t("report.title")}</h3>
      <p className="mt-1 text-sm text-ink-soft prose-measure">{t("report.body")}</p>
      {!signedIn ? (
        <p className="mt-3 text-sm"><Link href="/login" className="text-sky underline">{t("report.login")}</Link></p>
      ) : done ? (
        <p role="status" className="mt-3 text-sm text-clear">{t("report.sent")}</p>
      ) : (
        <>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--color-ink)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            {t("report.consent")}
          </label>
          <button type="button" className="btn btn-quiet mt-3" disabled={!consent || busy} onClick={send}>{t("report.send")}</button>
        </>
      )}
      <ErrorNote text={err} />
    </section>
  );
}

export function ContactList({ contacts }: { contacts: AnalysisResult["contacts"] }) {
  const { t, pick, lang } = useApp();
  return (
    <ul className="space-y-3">
      {contacts.map((c) => (
        <li key={c.id}>
          <p>
            <strong>{pick(c.organization)}</strong>{" "}
            {c.kind === "phone" ? <a className="font-bold text-sky underline" href={`tel:${c.value}`}>{c.value}</a>
              : c.kind === "instruction" ? null
              : <span className="font-medium break-all" translate="no">{c.value}</span>}
          </p>
          <p className="text-sm text-ink-soft">{pick(c.purpose)}</p>
          <p className="text-xs text-ink-faint">{t("result.source")}: <a href={c.source_url} rel="noopener noreferrer nofollow" target="_blank" className="underline">{c.source_title}</a> — {t("result.checked")} {fmtDate(c.retrieved_on, lang)}</p>
        </li>
      ))}
    </ul>
  );
}
