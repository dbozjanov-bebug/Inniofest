"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { SchemeTrack, STAGES, type StageId } from "@/components/SchemeTrack";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";

/** Questions in the order a call usually unfolds. Each sits on one step of the scheme; the three on the last
 *  step are what the scheme is for, so a single "yes" there means hang up. Runs entirely in the browser. */
const QUESTIONS: { id: string; stage: StageId }[] = [
  { id: "authority", stage: "contact" },
  { id: "story", stage: "trust" },
  { id: "account", stage: "pressure" },
  { id: "hurry", stage: "pressure" },
  { id: "switch", stage: "pressure" },
  { id: "code", stage: "extraction" },
  { id: "money", stage: "extraction" },
  { id: "app", stage: "extraction" },
];

type Answer = "yes" | "no";

export default function CallPage() {
  const { t } = useApp();
  const [a, setA] = useState<Record<string, Answer>>({});

  const found = Object.fromEntries(STAGES.map((st) => [st,
    QUESTIONS.filter((q) => q.stage === st && a[q.id] === "yes").map((q) => t(`call.s.${q.id}` as DictKey))])) as Record<StageId, string[]>;
  const answered = Object.keys(a).length;
  const level = found.extraction.length ? "danger" : (found.contact.length || found.trust.length || found.pressure.length) ? "caution" : answered ? "clear" : "start";
  const tone = { danger: "border-danger bg-danger-soft", caution: "border-caution-fill bg-caution-soft", clear: "border-clear-fill bg-clear-soft", start: "border-line bg-felt" }[level];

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

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
        <section aria-labelledby="cq-title">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="cq-title" className="text-lg font-bold">{t("call.questions")}</h2>
            {answered > 0 && <button type="button" className="btn btn-ghost min-h-10 px-3 text-sm" onClick={() => setA({})}>{t("call.reset")}</button>}
          </div>
          <ol className="mt-4 divide-y divide-line overflow-hidden rounded-[1.125rem] border border-line bg-felt shadow-[var(--shadow-lift)]">
            {QUESTIONS.map((q, i) => {
              const v = a[q.id];
              const crit = q.stage === "extraction";
              return (
                <li key={q.id} data-q={q.id} className={`px-4 py-4 sm:px-6 ${v === "yes" ? (crit ? "bg-danger-soft/60" : "bg-caution-soft/50") : ""}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p id={`cq-${q.id}`} className="flex gap-3 text-[1.02rem]">
                      <span className="num w-5 shrink-0 font-semibold text-ink-faint">{i + 1}</span>
                      <span>{t(`call.q.${q.id}` as DictKey)}<span className="sr-only"> ({t(`an.${q.stage}` as DictKey)})</span></span>
                    </p>
                    <div role="group" aria-labelledby={`cq-${q.id}`} className="flex shrink-0 gap-2 pl-8 sm:pl-0">
                      {(["yes", "no"] as const).map((x) => (
                        <button key={x} type="button" aria-pressed={v === x}
                          onClick={() => setA((p) => { const n = { ...p }; if (n[q.id] === x) delete n[q.id]; else n[q.id] = x; return n; })}
                          className={`min-h-11 min-w-[4.5rem] rounded-full px-4 text-[0.95rem] font-semibold transition-colors ${v === x
                            ? (x === "yes" ? (crit ? "bg-danger text-white" : "bg-caution text-white") : "bg-ink text-white")
                            : "bg-felt text-ink ring-1 ring-inset ring-line-strong/60 hover:ring-ink"}`}>
                          {t(x === "yes" ? "call.yes" : "call.no")}
                        </button>
                      ))}
                    </div>
                  </div>
                  {v === "yes" && crit && (
                    <p className="mt-2 flex items-center gap-2 pl-8 font-semibold text-danger"><Icon name="alert" className="h-4 w-4" />{t("call.stop")}</p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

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

      {/* Phones: the verdict panel sits below the questions, so keep its headline in reach while answering. */}
      {(level === "danger" || level === "caution") && (
        <a href="#cv-title" data-testid="call-bar"
          className={`fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-field)] px-4 py-2 font-semibold text-white shadow-[var(--shadow-lift)] md:bottom-4 lg:hidden ${level === "danger" ? "bg-danger" : "bg-caution"}`}>
          <span className="flex items-center gap-2"><Icon name={level === "danger" ? "alert" : "phone"} className="h-5 w-5 shrink-0" />{t(`call.v.${level}` as DictKey)}</span>
          <Icon name="arrow" className="h-4 w-4 shrink-0 rotate-90" />
        </a>
      )}
    </>
  );
}
