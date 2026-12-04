"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ErrorNote, Loading, Page } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { L10n } from "@/lib/types";

type Deal = { mode: string; items: { id: string; sender: string; text: L10n }[]; round: object; token: string; pass_threshold: number };
type Graded = { score: number; passed: boolean; items: { id: string; correct: boolean; label: string; why: L10n }[]; events: { xp: number; badges: string[] } };

function Inner() {
  const { t, pick } = useApp();
  const mode = useSearchParams().get("mode") === "advanced_mastery" ? "advanced_mastery" : "inbox";
  const [deal, setDeal] = useState<Deal | null>(null);
  const [labels, setLabels] = useState<Record<string, "scam" | "legit">>({});
  const [res, setRes] = useState<Graded | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRes(null); setLabels({}); setErr(null);
    try { setDeal(await api<Deal>(`/simulator/inbox?mode=${mode}`)); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  }, [mode, t]);
  useEffect(() => { load(); }, [load]);

  if (err && !deal) return <ErrorNote text={err} />;
  if (!deal) return <Loading />;
  const byId = new Map(res?.items.map((i) => [i.id, i]) ?? []);
  const done = Object.keys(labels).length === deal.items.length;

  return (
    <>
      <ol className="space-y-3">
        {deal.items.map((m, i) => {
          const g = byId.get(m.id);
          return (
            <li key={m.id} className={`sheet p-4 ${g ? (g.correct ? "border-clear" : "border-danger") : ""}`}>
              <p className="text-sm font-semibold text-ink-soft">{m.sender}</p>
              <p className="mt-1 font-serif text-[1.08rem] leading-relaxed">{pick(m.text)}</p>
              <div role="radiogroup" aria-label={`${i + 1}`} className="mt-3 flex gap-2">
                {(["scam", "legit"] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={labels[m.id] === v} disabled={!!res}
                    onClick={() => setLabels({ ...labels, [m.id]: v })}
                    className={`btn ${labels[m.id] === v ? (v === "scam" ? "btn-danger" : "btn-primary") : "btn-quiet"}`}>
                    {t(v === "scam" ? "sim.scam" : "sim.legit")}
                  </button>
                ))}
              </div>
              {g && (
                <p className="mt-3 text-sm">
                  <strong className={g.correct ? "text-clear" : "text-danger"}>{t(g.correct ? "lesson.correct" : "lesson.incorrect")}:</strong>{" "}
                  {t(g.label === "scam" ? "sim.scam" : "sim.legit")}. {pick(g.why)}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <div className="sticky bottom-16 mt-6 flex flex-wrap items-center gap-4 rounded-[var(--radius-sheet)] bg-paper/95 py-3 lg:bottom-0">
        {!res ? (
          <button type="button" className="btn btn-primary" disabled={!done} onClick={async () => {
            try { setRes(await api<Graded>("/simulator/inbox", { body: { round: deal.round, token: deal.token, labels } })); }
            catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
          }}>{t("sim.check")} ({Object.keys(labels).length}/{deal.items.length})</button>
        ) : (
          <>
            <p role="status" className="font-bold">{t("sim.score")}: {Math.round(res.score * 100)}% — {t(res.passed ? "sim.passed" : "sim.notpassed")}{res.events.xp ? ` · +${res.events.xp} XP` : ""}</p>
            <button type="button" className="btn btn-quiet" onClick={load}>{t("sim.again")}</button>
          </>
        )}
      </div>
      <ErrorNote text={err} />
    </>
  );
}

export default function Inbox() {
  const { t } = useApp();
  return (
    <Page title={t("sim.mode.inbox")} lede={`${t("sim.mode.inbox.d")} ${t("lesson.fictional")}`}>
      <Suspense><Inner /></Suspense>
    </Page>
  );
}
