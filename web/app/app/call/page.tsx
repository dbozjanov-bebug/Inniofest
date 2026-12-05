"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { SchemeTrack, STAGES, type StageId } from "@/components/SchemeTrack";
import { useApp } from "@/lib/app-context";
import { type Answer, isCritical, levelOf, numberNote, QUESTIONS } from "@/lib/call";
import type { DictKey } from "@/lib/dict";
import type { Contact } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/**
 * Call companion. Answers, and any number typed in, stay in this tab: the page only loads the public list
 * of official contacts to compare numbers against. `?unknown=1` (opened from the Android app's notification
 * for a number that is not in contacts) starts in quick mode with a banner; `?quick=1` starts in quick mode.
 */
export default function CallPage() {
  const { t } = useApp();
  const [a, setA] = useState<Record<string, Answer>>({});
  const [quick, setQuick] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("unknown") === "1") { setUnknown(true); setQuick(true); }
    if (p.get("quick") === "1") setQuick(true);
  }, []);

  const found = Object.fromEntries(STAGES.map((st) => [st,
    QUESTIONS.filter((q) => q.stage === st && a[q.id] === "yes").map((q) => t(`call.s.${q.id}` as DictKey))])) as Record<StageId, string[]>;
  const level = levelOf(a);
  const tone = { danger: "border-danger bg-danger-soft", caution: "border-caution-fill bg-caution-soft", clear: "border-clear-fill bg-clear-soft", start: "border-line bg-felt" }[level];
  const answer = (id: string, x: Answer) => setA((p) => { const n = { ...p }; if (n[id] === x) delete n[id]; else n[id] = x; return n; });
  const reset = () => { setA({}); setEnded(false); window.scrollTo({ top: 0 }); };

  return (
    <>
      <div className="enter mx-auto w-full max-w-6xl px-4 pb-24 pt-8 sm:px-6 lg:py-12">
        <header className="max-w-3xl">
          <h1 className="flex items-center gap-3 text-[2.25rem] font-bold leading-[1.05] tracking-[-0.04em] sm:text-[3rem]">
            <Icon name="phone" className="h-9 w-9 text-brand sm:h-11 sm:w-11" />{t("call.title")}
          </h1>
          <p className="mt-4 text-lg text-ink-soft">{t("call.lede")}</p>
          <p className="mt-3 flex items-start gap-2 text-sm text-ink-soft"><Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{t("call.private")}</p>
        </header>

        {unknown && !ended && (
          <div role="status" className="mt-6 flex max-w-3xl gap-3 rounded-[var(--radius-field)] bg-ink px-4 py-3 text-white">
            <Icon name="phone" className="mt-0.5 h-5 w-5 shrink-0" />
            <p><strong className="font-semibold">{t("call.unknown")}</strong><span className="block text-white/80">{t("call.unknown.d")}</span></p>
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
          <div className="min-w-0 space-y-8">
            {ended ? <AfterCall level={level} found={found} onReset={reset} /> : (
              <section aria-labelledby="cq-title">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="cq-title" className="text-lg font-bold">{t("call.questions")}</h2>
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <div role="group" aria-label={t("call.mode.label")} className="flex flex-1 rounded-full bg-paper p-1 ring-1 ring-line sm:flex-none">
                      {([true, false] as const).map((m) => (
                        <button key={String(m)} type="button" aria-pressed={quick === m} onClick={() => setQuick(m)}
                          className={`min-h-9 flex-1 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold transition-colors ${quick === m ? "bg-felt text-ink shadow-sm ring-1 ring-line" : "text-ink-soft hover:text-ink"}`}>
                          {t(m ? "call.mode.quick" : "call.mode.full")}
                        </button>
                      ))}
                    </div>
                    {Object.keys(a).length > 0 && <button type="button" className="btn btn-ghost min-h-10 shrink-0 px-3 text-sm" onClick={reset}>{t("call.reset")}</button>}
                  </div>
                </div>
                {quick ? <QuickQuestions a={a} onAnswer={answer} /> : <AllQuestions a={a} onAnswer={answer} />}
              </section>
            )}
            {!ended && <Phrases />}
            {!ended && <NumberCheck />}
          </div>

          <aside aria-labelledby="cv-title" className="scroll-mt-24 lg:sticky lg:top-24">
            <div className={`rounded-[1.125rem] border-2 p-5 sm:p-6 ${tone}`}>
              <h2 id="cv-title" className="text-sm font-semibold text-ink-soft">{t("call.v.title")}</h2>
              <div aria-live="polite" aria-atomic="true">
                {level === "start" ? <p className="mt-2 text-lg">{t("call.v.start")}</p> : (
                  <>
                    <p className={`mt-2 text-[1.6rem] font-bold leading-tight ${level === "danger" ? "text-danger" : level === "caution" ? "text-caution" : "text-clear"}`}>
                      {t(`call.v.${level}` as DictKey)}
                    </p>
                    <p className="mt-2">{t(`call.v.${level}.why` as DictKey)}</p>
                  </>
                )}
              </div>
              {level === "danger" && (
                <ul className="mt-4 space-y-2 text-[0.95rem]">
                  <li className="flex gap-2"><Icon name="close" className="mt-0.5 h-4 w-4 shrink-0 text-danger" />{t("call.do.nothing")}</li>
                  <li className="flex gap-2"><Icon name="phone" className="mt-0.5 h-4 w-4 shrink-0 text-danger" />{t("call.do.callback")}</li>
                </ul>
              )}
              {(level === "danger" || level === "caution") && (
                <p className="mt-5 border-t border-ink/10 pt-4 text-sm">
                  {t("call.do.help")}{" "}
                  <Link href="/app/help" className="font-semibold text-brand underline underline-offset-2">{t("call.do.help.cta")}</Link>
                </p>
              )}
              {!ended && (
                <button type="button" onClick={() => { setEnded(true); window.scrollTo({ top: 0 }); }} className="btn btn-quiet mt-5 w-full">
                  <Icon name="check" className="h-4 w-4" />{t("call.end")}
                </button>
              )}
            </div>

            <section aria-labelledby="ct-title" className="mt-6 rounded-[1.125rem] border border-line bg-felt p-5">
              <h2 id="ct-title" className="text-sm font-semibold text-ink-soft">{t("an.title")}</h2>
              <div className="mt-4"><SchemeTrack found={found} compact column label={t("an.title")} /></div>
            </section>

            <p className="mt-6 text-sm text-ink-soft">
              {t("call.after")}{" "}
              <Link href="/app/scanner" className="font-semibold text-brand underline underline-offset-2">{t("q.submit")}</Link>
            </p>
          </aside>
        </div>
      </div>

      {/* Phones: the verdict panel sits below the questions, so keep its headline in reach while answering.
          Outside the animated wrapper: a transformed ancestor would pin `fixed` to it instead of the screen. */}
      {!ended && (level === "danger" || level === "caution") && (
        <a href="#cv-title" data-testid="call-bar"
          className={`fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-field)] px-4 py-2 font-semibold text-white shadow-[var(--shadow-lift)] md:bottom-4 lg:hidden ${level === "danger" ? "bg-danger" : "bg-caution"}`}>
          <span className="flex items-center gap-2"><Icon name={level === "danger" ? "alert" : "phone"} className="h-5 w-5 shrink-0" />{t(`call.v.${level}` as DictKey)}</span>
          <Icon name="arrow" className="h-4 w-4 shrink-0 rotate-90" />
        </a>
      )}
    </>
  );
}

function YesNo({ id, v, onAnswer, big = false, labelledBy }: { id: string; v?: Answer; onAnswer: (id: string, x: Answer) => void; big?: boolean; labelledBy: string }) {
  const { t } = useApp();
  const crit = isCritical(id);
  return (
    <div role="group" aria-labelledby={labelledBy} className={`flex shrink-0 gap-2 ${big ? "w-full gap-3" : ""}`}>
      {(["yes", "no"] as const).map((x) => (
        <button key={x} type="button" aria-pressed={v === x} onClick={() => onAnswer(id, x)}
          className={`rounded-full font-semibold transition-colors ${big ? "min-h-16 flex-1 text-xl" : "min-h-11 min-w-[4.5rem] px-4 text-[0.95rem]"} ${v === x
            ? (x === "yes" ? (crit ? "bg-danger text-white" : "bg-caution text-white") : "bg-ink text-white")
            : "bg-felt text-ink ring-1 ring-inset ring-line-strong/60 hover:ring-ink"}`}>
          {t(x === "yes" ? "call.yes" : "call.no")}
        </button>
      ))}
    </div>
  );
}

function AllQuestions({ a, onAnswer }: { a: Record<string, Answer>; onAnswer: (id: string, x: Answer) => void }) {
  const { t } = useApp();
  return (
    <ol className="mt-4 divide-y divide-line overflow-hidden rounded-[1.125rem] border border-line bg-felt shadow-[var(--shadow-lift)]">
      {QUESTIONS.map((q, i) => {
        const v = a[q.id];
        const crit = isCritical(q.id);
        return (
          <li key={q.id} data-q={q.id} className={`px-4 py-4 sm:px-6 ${v === "yes" ? (crit ? "bg-danger-soft/60" : "bg-caution-soft/50") : ""}`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p id={`cq-${q.id}`} className="flex gap-3 text-[1.02rem]">
                <span className="num w-5 shrink-0 font-semibold text-ink-faint">{i + 1}</span>
                <span>{t(`call.q.${q.id}` as DictKey)}<span className="sr-only"> ({t(`an.${q.stage}` as DictKey)})</span></span>
              </p>
              <div className="pl-8 sm:pl-0"><YesNo id={q.id} v={v} onAnswer={onAnswer} labelledBy={`cq-${q.id}`} /></div>
            </div>
            {v === "yes" && crit && (
              <p className="mt-2 flex items-center gap-2 pl-8 font-semibold text-danger"><Icon name="alert" className="h-4 w-4" />{t("call.stop")}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** One question at a time with large targets, for answering while busy or under stress. */
function QuickQuestions({ a, onAnswer }: { a: Record<string, Answer>; onAnswer: (id: string, x: Answer) => void }) {
  const { t } = useApp();
  const [i, setI] = useState(() => { const k = QUESTIONS.findIndex((q) => !a[q.id]); return k < 0 ? QUESTIONS.length : k; });
  const [stop, setStop] = useState(false);
  const done = i >= QUESTIONS.length;
  const q = QUESTIONS[Math.min(i, QUESTIONS.length - 1)];
  const n = (k: DictKey) => t(k).replace("{n}", String(Math.min(i + 1, QUESTIONS.length))).replace("{m}", String(QUESTIONS.length));

  function pick(x: Answer) {
    // In quick mode a tap always sets the answer (no toggling off), then moves on.
    if (a[q.id] !== x) onAnswer(q.id, x);
    if (x === "yes" && isCritical(q.id)) setStop(true);
    else setI((v) => v + 1);
  }

  if (stop) {
    return (
      <div data-testid="call-stop" role="alert" className="mt-4 rounded-[1.125rem] bg-danger p-6 text-white shadow-[var(--shadow-lift)] sm:p-8">
        <p className="flex items-center gap-3 text-[2.25rem] font-bold leading-none sm:text-[2.75rem]"><Icon name="alert" className="h-10 w-10" />{t("call.stop.title")}</p>
        <p className="mt-4 max-w-xl text-lg text-white/90">{t("call.stop.d")}</p>
        <button type="button" className="mt-6 min-h-12 rounded-full bg-white/15 px-5 font-semibold ring-1 ring-white/40 hover:bg-white/25"
          onClick={() => { setStop(false); setI((v) => v + 1); }}>{t("call.stop.continue")}</button>
      </div>
    );
  }

  return (
    <div data-testid="call-quick" className="mt-4 rounded-[1.125rem] border border-line bg-felt p-5 shadow-[var(--shadow-lift)] sm:p-8">
      {done ? <p className="text-lg">{t("call.quick.done")}</p> : (
        <>
          <div className="flex items-center justify-between text-sm text-ink-soft">
            <span className="num font-semibold">{n("call.quick.of")}</span>
            <span>{t(`an.${q.stage}` as DictKey)}</span>
          </div>
          <div aria-hidden="true" className="mt-2 h-1 rounded-full bg-line">
            <div className="h-1 rounded-full bg-brand transition-[width]" style={{ width: `${(i / QUESTIONS.length) * 100}%` }} />
          </div>
          <p id="qq-text" aria-live="polite" className="mt-6 min-h-[5.5rem] text-[1.45rem] font-semibold leading-snug sm:text-[1.65rem]">{t(`call.q.${q.id}` as DictKey)}</p>
          <div className="mt-6">
            <YesNo id={q.id} v={a[q.id]} big labelledBy="qq-text" onAnswer={(_, x) => pick(x)} />
          </div>
        </>
      )}
      <div className="mt-4 flex justify-between text-sm">
        <button type="button" className="btn btn-ghost min-h-10 px-2" disabled={i === 0} onClick={() => setI((v) => Math.max(0, v - 1))}>
          <Icon name="back" className="h-4 w-4" />{t("call.quick.back")}
        </button>
        {!done && <button type="button" className="btn btn-ghost min-h-10 px-2" onClick={() => setI((v) => v + 1)}>{t("call.quick.skip")}<Icon name="arrow" className="h-4 w-4" /></button>}
      </div>
    </div>
  );
}

function Phrases() {
  const { t } = useApp();
  return (
    <section aria-labelledby="say-title" className="rounded-[1.125rem] bg-paper p-5 ring-1 ring-line sm:p-6">
      <h2 id="say-title" className="text-lg font-bold">{t("call.say.title")}</h2>
      <ul className="mt-3 space-y-2 text-[1.05rem] font-medium">
        {(["call.say.1", "call.say.2", "call.say.3"] as DictKey[]).map((k) => <li key={k}>{t(k)}</li>)}
      </ul>
    </section>
  );
}

function NumberCheck() {
  const { t } = useApp();
  const contacts = useApi<Contact[]>("/contacts");
  const [num, setNum] = useState("");
  const official = useMemo(() => (contacts.data ?? []).filter((c) => c.kind === "phone").map((c) => c.value.replace(/\D/g, "")), [contacts.data]);
  const r = numberNote(num, official);
  const warn = r.note === "official" || r.note === "foreign" || r.note === "ru";
  return (
    <section aria-labelledby="num-title" className="rounded-[1.125rem] border border-line bg-felt p-5 sm:p-6">
      <h2 id="num-title" className="text-lg font-bold">{t("call.num.title")}</h2>
      <label htmlFor="callnum" className="lbl mt-3">{t("call.num.label")}</label>
      <input id="callnum" type="tel" inputMode="tel" autoComplete="off" value={num} onChange={(e) => setNum(e.target.value.slice(0, 24))}
        placeholder="+7 7__ ___ __ __" className="field max-w-xs" aria-describedby="num-note num-out" />
      <p id="num-note" className="mt-2 text-xs text-ink-soft">{t("call.num.private")}</p>
      <p id="num-out" aria-live="polite" className={`mt-3 text-[0.95rem] ${r.note === "empty" ? "sr-only" : warn ? "rounded-[var(--radius-field)] bg-caution-soft px-3 py-2 text-caution" : ""}`}>
        {r.note !== "empty" && t(`call.num.${r.note}` as DictKey).replaceAll("{n}", r.matched ?? "")}
      </p>
    </section>
  );
}

function AfterCall({ level, found, onReset }: { level: ReturnType<typeof levelOf>; found: Record<StageId, string[]>; onReset: () => void }) {
  const { t } = useApp();
  const risky = level === "danger" || level === "caution";
  return (
    <section aria-labelledby="end-title" data-testid="call-end" className="rounded-[1.125rem] border border-line bg-felt p-5 shadow-[var(--shadow-lift)] sm:p-7">
      <h2 id="end-title" className="text-2xl font-bold">{t("call.end.title")}</h2>
      <p className={`mt-2 text-lg ${level === "danger" ? "font-semibold text-danger" : level === "caution" ? "font-semibold text-caution" : ""}`}>{t(`call.end.${level}` as DictKey)}</p>
      {risky && <div className="mt-5"><SchemeTrack found={found} compact /></div>}
      <ul className="mt-6 space-y-3">
        {risky && (
          <li className="flex gap-2"><Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <span>{t("call.do.help")} <Link href="/app/help" className="font-semibold text-brand underline underline-offset-2">{t("call.do.help.cta")}</Link></span></li>
        )}
        <li className="flex gap-2"><Icon name="message" className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
          <Link href="/app/scanner" className="font-semibold text-brand underline underline-offset-2">{t("call.end.sms")}</Link></li>
        {risky && <li className="flex gap-2"><Icon name="close" className="mt-0.5 h-5 w-5 shrink-0 text-ink-soft" />{t("call.end.block")}</li>}
      </ul>
      <button type="button" className="btn btn-primary mt-6" onClick={onReset}><Icon name="phone" className="h-4 w-4" />{t("call.end.again")}</button>
    </section>
  );
}
