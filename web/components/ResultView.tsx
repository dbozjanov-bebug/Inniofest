"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { AnalysisResult, Reason, Verdict } from "@/lib/types";
import { AnnotatedMessage } from "./AnnotatedMessage";
import { mlLevelKey } from "./Check";
import { Icon } from "./Icon";
import { IncidentHelp } from "./IncidentHelp";
import { NextStep, SchemeTrack, STAGES, type StageId } from "./SchemeTrack";
import { ErrorNote, fmtDate } from "./ui";

export const TONE: Record<Verdict, { bar: string; soft: string; text: string }> = {
  DANGEROUS: { bar: "bg-danger-fill", soft: "bg-danger-soft", text: "text-danger" },
  SUSPICIOUS: { bar: "bg-caution-fill", soft: "bg-caution-soft", text: "text-caution" },
  INSUFFICIENT_INFORMATION: { bar: "bg-unknown", soft: "bg-unknown-soft", text: "text-unknown" },
  NO_OBVIOUS_THREAT_INDICATORS: { bar: "bg-clear-fill", soft: "bg-clear-soft", text: "text-clear" },
};

/** The report's four risk states, in scale order. "Low" means "no typical signs found", never "safe". */
const LEVEL: Record<Verdict, { key: DictKey; sum: DictKey; step: number }> = {
  NO_OBVIOUS_THREAT_INDICATORS: { key: "q.risk.low", sum: "q.sum.low", step: 1 },
  SUSPICIOUS: { key: "q.risk.mid", sum: "q.sum.mid", step: 2 },
  DANGEROUS: { key: "q.risk.high", sum: "q.sum.high", step: 3 },
  INSUFFICIENT_INFORMATION: { key: "q.risk.none", sum: "q.sum.none", step: 0 },
};

export function VerdictIcon({ v, size = 28 }: { v: Verdict; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 28 28", "aria-hidden": true, fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round" } as const;
  if (v === "DANGEROUS") return <svg {...common}><path d="M14 3 26 24H2Z" strokeLinejoin="round" /><path d="M14 11v6M14 20v1" /></svg>;
  if (v === "SUSPICIOUS") return <svg {...common}><circle cx="14" cy="14" r="11" /><path d="M14 8v8M14 19v1" /></svg>;
  if (v === "INSUFFICIENT_INFORMATION") return <svg {...common}><circle cx="14" cy="14" r="11" /><path d="M10.5 11a3.5 3.5 0 1 1 4.5 3.3c-.7.3-1 .8-1 1.5V17M14 20v1" /></svg>;
  return <svg {...common}><circle cx="14" cy="14" r="11" /><path d="m9 14.5 3.3 3.2L19 10.5" /></svg>;
}

const STRENGTH: Record<string, { key: DictKey; dots: number }> = {
  high: { key: "q.str.high", dots: 3 }, medium: { key: "q.str.mid", dots: 2 }, low: { key: "q.str.low", dots: 1 },
};

function Strength({ s, critical }: { s: string; critical: boolean }) {
  const { t } = useApp();
  const v = STRENGTH[s] ?? STRENGTH.low;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
      <span aria-hidden="true" className="flex gap-0.5">
        {[1, 2, 3].map((d) => <span key={d} className={`h-1.5 w-3 rounded-full ${d <= v.dots ? (critical ? "bg-danger-fill" : "bg-ink-soft") : "bg-line"}`} />)}
      </span>
      {critical ? t("q.str.critical") : t(v.key)}
    </span>
  );
}

/** Four-step scale; the current state is filled. */
function RiskScale({ v }: { v: Verdict }) {
  const { t } = useApp();
  const step = LEVEL[v].step;
  const cells: { key: DictKey; on: string }[] = [
    { key: "q.risk.low", on: "bg-clear-fill" }, { key: "q.risk.mid", on: "bg-caution-fill" }, { key: "q.risk.high", on: "bg-danger-fill" },
  ];
  return (
    <div>
      <div className="flex gap-1" aria-hidden="true">
        {cells.map((c, i) => <span key={c.key} className={`h-1.5 flex-1 rounded-full ${step === i + 1 ? c.on : "bg-ink/10"}`} />)}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-ink-soft" aria-hidden="true">
        {cells.map((c, i) => <span key={c.key} className={step === i + 1 ? "font-semibold text-ink" : ""}>{t(c.key)}</span>)}
      </div>
    </div>
  );
}

function H({ id, children, n }: { id: string; children: React.ReactNode; n?: number }) {
  return (
    <h3 id={id} className="flex items-baseline gap-2 text-lg font-bold">
      {children}{n != null && <span className="num text-sm font-medium text-ink-faint">{n}</span>}
    </h3>
  );
}

export function ResultView({ r, onReset }: { r: AnalysisResult; onReset?: () => void }) {
  const { t, pick, lang, user } = useApp();
  const [active, setActive] = useState<number | null>(null);
  const tone = TONE[r.verdict];
  const level = LEVEL[r.verdict];
  const risks = r.reasons.map((x, i) => ({ ...x, i })).filter((x) => x.kind !== "benign");
  const benign = r.reasons.filter((x) => x.kind === "benign");
  const critical = risks.filter((x) => x.critical).length;
  const showText = r.source !== "url" && r.text.trim().length > 0;
  const hasSpans = r.reasons.some((x) => x.spans.length);
  const notes = r.uncertainty.notes.filter((n) => n.id !== "not_probability");
  const n = (k: DictKey, v: number | string) => t(k).replace("{n}", String(v));

  // Evidence tiers
  const confirmed = [
    ...r.threat_matches.map((m) => ({ id: m.id, node: (
      <>
        <Link href={`/app/radar/${encodeURIComponent(m.id)}`} className="font-semibold underline decoration-line underline-offset-4 hover:decoration-ink">{pick(m.title)}</Link>
        <span className="block text-xs text-ink-soft">
          {t(`radar.status.${m.verification_status}` as DictKey) || m.verification_status}
          {m.sources[0] ? `, ${m.sources[0].publisher}` : ""}
          {m.last_confirmed ? `, ${fmtDate(m.last_confirmed, lang)}` : ""}
        </span>
      </>) })),
    ...r.urls.filter((u) => u.known_malicious).map((u) => ({ id: `km-${u.host}`, node: <span><strong className="break-all" translate="no">{u.registrable_domain || u.host_unicode}</strong> — {t("q.ev.malicious")}</span> })),
    ...r.urls.filter((u) => u.is_official).map((u) => ({ id: `of-${u.host}`, node: <span><strong className="break-all" translate="no">{u.registrable_domain}</strong> — {t("result.official")} {u.official_organization}</span> })),
  ];
  const urlSignals = r.urls.reduce((a, u) => a + u.signals.length, 0);
  const ml = r.components.ml;

  // Where the message sits on the four steps of a scheme: signal ids shown by the titles the report already uses.
  const titleOf = new Map(r.reasons.map((x) => [x.signal, x.title]));
  const track = Object.fromEntries(STAGES.map((st) => {
    const ids = r.anatomy?.stages.find((s) => s.id === st)?.signals ?? [];
    return [st, [...new Set(ids.map((id) => titleOf.get(id) ?? id))]];
  })) as Record<StageId, string[]>;
  const furthest = (r.anatomy?.furthest ?? null) as StageId | null;

  return (
    <article aria-labelledby="verdict-title" className="enter overflow-hidden rounded-[1.125rem] border border-line bg-felt shadow-[var(--shadow-lift)]">
      {/* 1–3: status, scheme, conclusion */}
      <header className={`relative ${tone.soft} px-5 pb-6 pt-5 sm:px-8 sm:pt-7`}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs text-ink-soft">
          <span className="font-semibold">{t("q.report")}</span>
          <span className="num">{t("q.report.id")} {r.analysis_id.slice(0, 8)}</span>
        </div>
        <div className="mt-4 grid gap-6 md:grid-cols-[minmax(0,1fr)_15rem] md:items-end">
          <div className="min-w-0">
            <div className={`flex items-center gap-3 ${tone.text}`}>
              <VerdictIcon v={r.verdict} size={30} />
              <h2 id="verdict-title" className={`text-[1.65rem] font-bold leading-tight sm:text-[2rem] ${tone.text}`}>{r.verdict_label}</h2>
            </div>
            {r.category_label && r.verdict !== "NO_OBVIOUS_THREAT_INDICATORS" && (
              <p className="mt-3 text-lg">
                <span className="text-ink-soft">{t("q.scheme")}: </span><strong className="font-semibold">{r.category_label}</strong>
              </p>
            )}
            <p className="mt-3 max-w-[60ch] text-[1.05rem] leading-relaxed">{t(level.sum)}</p>
            {risks.length > 0 && (
              <p className="mt-2 text-sm text-ink-soft">
                {n("q.sum.count", risks.length)}{critical > 0 && `, ${n("q.sum.crit", critical)}`}.
              </p>
            )}
          </div>
          <div className="md:pb-1">
            {r.verdict !== "INSUFFICIENT_INFORMATION" ? <RiskScale v={r.verdict} /> : (
              <p className="rounded-[var(--radius-field)] bg-felt/70 px-3 py-2 text-sm">{t("q.risk.none.note")}</p>
            )}
          </div>
        </div>
        <dl className="mt-6 grid gap-x-8 gap-y-3 border-t border-ink/10 pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-ink-soft">{t("q.level")}</dt>
            <dd className="font-semibold">{t(level.key)}</dd>
          </div>
          <div>
            <dt className="text-ink-soft">{t("result.index")}</dt>
            <dd><span className="num font-semibold">{r.risk_index}</span><span className="text-ink-soft"> / 100 · {t("q.index.short")}</span></dd>
          </div>
          <div>
            <dt className="text-ink-soft">{t("result.confidence")}</dt>
            <dd className="font-medium">{r.uncertainty.text}</dd>
          </div>
        </dl>
        {notes.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {notes.map((x) => <li key={x.id} className="flex gap-2"><Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" />{x.text}</li>)}
          </ul>
        )}
      </header>

      <div className="divide-y divide-line">
        {r.injection_detected && (
          <p className="flex gap-2 bg-caution-soft px-5 py-3 text-sm text-caution sm:px-8"><Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />{t("q.injection")}</p>
        )}
        {r.ocr && r.source === "image" && r.ocr.low_confidence && (
          <p className="flex gap-2 bg-mark-soft/60 px-5 py-3 text-sm sm:px-8"><Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />{t("result.ocr.low")}</p>
        )}

        {furthest && r.verdict !== "NO_OBVIOUS_THREAT_INDICATORS" && (
          <section aria-labelledby="an-title" className="px-5 py-6 sm:px-8">
            <H id="an-title">{t("an.title")}</H>
            <p className="mt-1 max-w-[68ch] text-sm text-ink-soft">{t("an.lede")}</p>
            <div className="mt-5"><SchemeTrack found={track} compact /></div>
            <NextStep furthest={furthest} />
          </section>
        )}

        {/* Evidence tiers: what is confirmed, what was found, what the model thinks */}
        <section aria-labelledby="ev-title" className="px-5 py-6 sm:px-8">
          <H id="ev-title">{t("q.ev.title")}</H>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="rounded-[var(--radius-field)] border border-line p-4">
              <p className="flex items-center gap-2 font-semibold"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-white"><Icon name="check" className="h-3.5 w-3.5" /></span>{t("q.ev.confirmed")}</p>
              <p className="mt-1 text-xs text-ink-soft">{t("q.ev.confirmed.what")}</p>
              {confirmed.length ? (
                <ul className="mt-3 space-y-2 text-sm">{confirmed.map((c) => <li key={c.id}>{c.node}</li>)}</ul>
              ) : <p className="mt-3 text-sm">{t("q.ev.confirmed.none")}</p>}
            </div>
            <div className="rounded-[var(--radius-field)] border border-line p-4">
              <p className="flex items-center gap-2 font-semibold"><span className="grid h-6 w-6 place-items-center rounded-full bg-mark text-ink"><Icon name="eye" className="h-3.5 w-3.5" /></span>{t("q.ev.found")}</p>
              <p className="mt-1 text-xs text-ink-soft">{t("q.ev.found.what")}</p>
              <ul className="mt-3 space-y-1 text-sm">
                <li>{n("q.ev.found.signs", risks.length)}</li>
                {r.manipulation_patterns.length > 0 && <li>{n("q.ev.found.tactics", r.manipulation_patterns.length)}</li>}
                {r.urls.length > 0 && <li>{n("q.ev.found.links", r.urls.length)}{urlSignals > 0 && `, ${n("q.ev.found.urlsig", urlSignals)}`}</li>}
                {benign.length > 0 && <li className="text-clear">{n("q.ev.found.benign", benign.length)}</li>}
              </ul>
            </div>
            <div className="rounded-[var(--radius-field)] border border-dashed border-line-strong/50 p-4">
              <p className="flex items-center gap-2 font-semibold"><span className="grid h-6 w-6 place-items-center rounded-full bg-unknown-soft text-unknown ring-1 ring-line"><Icon name="sparkle" className="h-3.5 w-3.5" /></span>{t("q.ev.model")}</p>
              <p className="mt-1 text-xs text-ink-soft">{t("q.ev.model.what")}</p>
              <p className="mt-3 text-sm">{ml == null ? t("q.ev.model.off") : t(mlLevelKey(ml))}</p>
              {r.disagreement && <p className="mt-2 text-sm text-caution">{t("q.ev.disagree")}</p>}
            </div>
          </div>
        </section>

        {/* 4–5: signs and highlighted fragments */}
        {(risks.length > 0 || showText) && (
          <section aria-labelledby="signs-title" className="px-5 py-6 sm:px-8">
            <div className={`grid gap-8 ${showText && risks.length ? "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""}`}>
              {showText && (
                <div className="min-w-0">
                  <H id="frag-title">{r.source === "image" ? t("result.ocr") : t("q.fragments")}</H>
                  <p className="mt-1 text-sm text-ink-soft">{hasSpans ? t("q.fragments.note") : t("q.fragments.none")}</p>
                  <div className="mt-4 max-h-[28rem] overflow-auto rounded-[var(--radius-field)] bg-paper px-4 py-4 sm:px-5">
                    <AnnotatedMessage text={r.text} reasons={r.reasons} active={active} onActivate={setActive} />
                  </div>
                </div>
              )}
              {risks.length > 0 && (
                <div className="min-w-0">
                  <H id="signs-title" n={risks.length}>{t("q.signs")}</H>
                  <p className="mt-1 text-sm text-ink-soft">{t("q.signs.note")}</p>
                  {/* 6: detailed explanations, one per sign */}
                  <ol className="mt-4 space-y-2">
                    {risks.map((x) => <SignItem key={x.signal + x.i} x={x} idx={x.i} active={active === x.i} onActivate={setActive} />)}
                  </ol>
                </div>
              )}
            </div>
            {r.manipulation_patterns.length > 0 && (
              <div className="mt-6">
                <p className="text-sm font-semibold">{t("result.tactics")}</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {r.manipulation_patterns.map((m) => <li key={m.id} className="chip bg-felt text-ink">{m.label}</li>)}
                </ul>
              </div>
            )}
          </section>
        )}

        {r.urls.length > 0 && (
          <section aria-labelledby="links-title" className="px-5 py-6 sm:px-8">
            <H id="links-title" n={r.urls.length}>{t("result.links")}</H>
            <p className="mt-1 text-sm text-ink-soft">{t("result.links.note")}</p>
            <ul className="mt-4 space-y-3">
              {r.urls.map((u, i) => (
                <li key={i} className="rounded-[var(--radius-field)] border border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 break-all font-medium" translate="no">{u.defanged}</p>
                    <span className={`chip ${TONE[u.verdict].soft} ${TONE[u.verdict].text} border-transparent`}>{t(LEVEL[u.verdict].key)}</span>
                  </div>
                  <p className="mt-2 text-sm">
                    {u.is_official ? <span className="text-clear">{t("result.official")} {u.official_organization}</span>
                      : <>{t("result.owner")}: <strong className="break-all" translate="no">{u.registrable_domain || u.host_unicode}</strong></>}
                  </p>
                  {u.signals.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm text-ink-soft">
                      {u.signals.map((s) => <li key={s.id} className="flex gap-2"><span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-caution-fill" />{s.label}{s.detail ? ` (${s.detail})` : ""}</li>)}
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

        {/* 7: recommendations */}
        {r.actions.length > 0 && (
          <section aria-labelledby="do-title" className="bg-paper/60 px-5 py-6 sm:px-8">
            <H id="do-title">{t("q.recs")}</H>
            <ol className="mt-4 grid gap-3 md:grid-cols-2">
              {r.actions.map((a, i) => (
                <li key={i} className="flex gap-3 rounded-[var(--radius-field)] bg-felt p-4 ring-1 ring-line">
                  <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span>
                  <span className="pt-0.5">{a}</span>
                </li>
              ))}
            </ol>
            {r.contacts.length > 0 && (
              <div className="mt-6">
                <p className="mb-2 font-semibold">{t("result.contacts")}</p>
                <ContactList contacts={r.contacts} />
              </div>
            )}
          </section>
        )}

        {(r.verdict === "DANGEROUS" || r.verdict === "SUSPICIOUS") && (
          <section aria-labelledby="inc-title" className="px-5 py-6 sm:px-8">
            <H id="inc-title">{t("inc.title")}</H>
            <p className="mt-1 text-sm text-ink-soft">{t("inc.sub")}</p>
            <div className="mt-4"><IncidentHelp headingLevel={3} /></div>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-3 px-5 py-5 sm:px-8">
          {onReset && <button type="button" onClick={onReset} className="btn btn-primary"><Icon name="scan" className="h-4 w-4" />{t("result.again")}</button>}
          <ShareButton r={r} />
          {r.academy.competency && (
            <Link href={`/app/academy?competency=${r.academy.competency}`} className="btn btn-quiet"><Icon name="book" className="h-4 w-4" />{t("result.learn")}</Link>
          )}
          <p className="w-full text-xs text-ink-soft sm:ml-auto sm:w-auto">{r.saved_to_history ? t("q.saved") : t("q.notsaved")}</p>
        </div>

        <div className="grid gap-6 px-5 py-6 sm:px-8 lg:grid-cols-2">
          <Feedback r={r} />
          {(r.verdict === "DANGEROUS" || r.verdict === "SUSPICIOUS") && r.source !== "url" && <ReportBox r={r} signedIn={!!user} />}
        </div>
      </div>
    </article>
  );
}

/** Shares the conclusion and the steps, never the original message (it may hold personal data). */
function ShareButton({ r }: { r: AnalysisResult }) {
  const { t } = useApp();
  const [msg, setMsg] = useState<DictKey | null>(null);
  async function share() {
    const text = [
      `${t("q.share.by")}: ${r.verdict_label}`,
      r.category_label && r.verdict !== "NO_OBVIOUS_THREAT_INDICATORS" ? `${t("q.scheme")}: ${r.category_label}` : "",
      t(LEVEL[r.verdict].sum),
      r.actions.length ? `${t("q.share.what")}:\n${r.actions.map((a, i) => `${i + 1}. ${a}`).join("\n")}` : "",
      window.location.origin,
    ].filter(Boolean).join("\n\n");
    try {
      if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setMsg("q.share.done");
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setMsg("q.share.fail");
    }
  }
  return (
    <>
      <button type="button" onClick={share} className="btn btn-quiet"><Icon name="paste" className="h-4 w-4" />{t("q.share")}</button>
      {msg && <span role="status" className="text-sm text-ink-soft">{t(msg)}</span>}
    </>
  );
}

function SignItem({ x, idx, active, onActivate }: { x: Reason; idx: number; active: boolean; onActivate: (i: number | null) => void }) {
  const { t } = useApp();
  return (
    <li onMouseEnter={() => onActivate(idx)} onMouseLeave={() => onActivate(null)}>
      <details className={`xp rounded-[var(--radius-field)] border transition-colors ${active ? "border-mark bg-mark-soft/30" : "border-line"}`}
        onFocus={() => onActivate(idx)} onBlur={() => onActivate(null)}>
        <summary className="flex min-h-12 items-start gap-3 px-3.5 py-3">
          <span aria-hidden="true" className={`num mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${x.spans.length ? "bg-mark text-ink" : "bg-line text-ink-soft"}`}>{idx + 1}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold leading-snug">{x.title}</span>
            <Strength s={x.strength} critical={x.critical} />
          </span>
          <Icon name="chevron" className="chev mt-1 h-4 w-4 shrink-0 text-ink-soft" />
        </summary>
        <div className="xp-body px-3.5 pb-3.5 pl-[3.25rem] text-sm">
          <p>{x.why}</p>
          {x.spans.length > 0 && (
            <p className="mt-2 text-ink-soft">{t("q.sign.where")}: {x.spans.slice(0, 3).map((s, j) => <q key={j} className="mr-1.5 text-ink">{s.text}</q>)}</p>
          )}
        </div>
      </details>
    </li>
  );
}

function Feedback({ r }: { r: AnalysisResult }) {
  const { t } = useApp();
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function send(label: string) {
    setBusy(true);
    setErr(null);
    try {
      await api(`/analyses/${r.analysis_id}/feedback`, { body: { label } });
      setSent(true);
    } catch (e) {
      setErr(errText(t, e instanceof ApiError ? e.code : "generic"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="fb-title">
      <h3 id="fb-title" className="font-semibold">{t("result.feedback")}</h3>
      <p className="mt-1 text-sm text-ink-soft">{t("q.fb.note")}</p>
      {sent ? <p role="status" className="mt-3 flex items-center gap-2 text-sm text-clear"><Icon name="check" className="h-4 w-4" />{t("result.fb.thanks")}</p> : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="btn btn-quiet min-h-10" onClick={() => send("correct")}>{t("result.fb.correct")}</button>
          <button type="button" disabled={busy} className="btn btn-quiet min-h-10" onClick={() => send("false_positive")}>{t("result.fb.fp")}</button>
          <button type="button" disabled={busy} className="btn btn-quiet min-h-10" onClick={() => send("false_negative")}>{t("result.fb.fn")}</button>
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
    <section aria-labelledby="rep-title" className="lg:border-l lg:border-line lg:pl-6">
      <h3 id="rep-title" className="font-semibold">{t("report.title")}</h3>
      <p className="mt-1 text-sm text-ink-soft prose-measure">{t("report.body")}</p>
      {!signedIn ? (
        <p className="mt-3 text-sm"><Link href="/login" className="font-medium text-brand underline underline-offset-2">{t("report.login")}</Link></p>
      ) : done ? (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm text-clear"><Icon name="check" className="h-4 w-4" />{t("report.sent")}</p>
      ) : (
        <>
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--color-brand)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            {t("report.consent")}
          </label>
          <button type="button" className="btn btn-quiet mt-3 min-h-10" disabled={!consent || busy} onClick={send}>{t("report.send")}</button>
        </>
      )}
      <ErrorNote text={err} />
    </section>
  );
}

export function ContactList({ contacts }: { contacts: AnalysisResult["contacts"] }) {
  const { t, pick, lang } = useApp();
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {contacts.map((c) => (
        <li key={c.id} className="rounded-[var(--radius-field)] bg-felt p-4 ring-1 ring-line">
          <p>
            <strong>{pick(c.organization)}</strong>{" "}
            {c.kind === "phone" ? <a className="num font-bold text-brand underline underline-offset-2" href={`tel:${c.value}`}>{c.value}</a>
              : c.kind === "instruction" ? null
              : <span className="break-all font-medium" translate="no">{c.value}</span>}
          </p>
          <p className="mt-1 text-sm text-ink-soft">{pick(c.purpose)}</p>
          <p className="mt-2 text-xs text-ink-soft">{t("result.source")}: <a href={c.source_url} rel="noopener noreferrer nofollow" target="_blank" className="underline">{c.source_title}</a>, {t("result.checked")} {fmtDate(c.retrieved_on, lang)}</p>
        </li>
      ))}
    </ul>
  );
}
