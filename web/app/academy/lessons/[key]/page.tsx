"use client";

import Link from "next/link";
import { use, useState } from "react";
import { Choice } from "@/components/Choice";
import { ErrorNote, Loading, Page } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { L10n, Option } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Lesson = {
  key: string; competency: string; minutes: number; title: L10n; objective: L10n; explanation: L10n;
  scenario: { channel: string; sender: string; message: L10n };
  decision: { prompt: L10n; options: Option[] };
  transfer: { context?: L10n; prompt: L10n; options: Option[] };
};
type Graded = { correct: boolean; correct_option: string; feedback?: Record<string, L10n>; debrief?: L10n;
  events: { xp: number; badges: string[]; mastered: boolean }; completed?: boolean; next_review_at?: string };

export default function LessonPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = use(params);
  const { t, pick, user } = useApp();
  const { data: les, error } = useApi<Lesson>(`/academy/lessons/${key}`);
  const [choice, setChoice] = useState<string | null>(null);
  const [dec, setDec] = useState<Graded | null>(null);
  const [trChoice, setTrChoice] = useState<string | null>(null);
  const [tr, setTr] = useState<Graded | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [t0] = useState(() => Date.now());

  if (error) return <Page title={t("ac.title")}><ErrorNote text={errText(t, error)} /></Page>;
  if (!les) return <Page title={t("ac.title")}><Loading /></Page>;

  async function answer(part: "decision" | "transfer", c: string) {
    setErr(null);
    try {
      const r = await api<Graded>(`/academy/lessons/${key}/answer`, { body: { part, choice: c, response_ms: Date.now() - t0 } });
      if (part === "decision") setDec(r); else setTr(r);
    } catch (e) {
      setErr(errText(t, e instanceof ApiError ? e.code : "generic"));
    }
  }
  const xp = (dec?.events.xp ?? 0) + (tr?.events.xp ?? 0);

  return (
    <Page title={pick(les.title)}>
      <section aria-labelledby="obj" className="mb-8">
        <h2 id="obj" className="text-sm font-semibold text-ink-soft">{t("lesson.objective")}</h2>
        <p className="mt-1 text-lg font-medium">{pick(les.objective)}</p>
        <p className="mt-4 prose-measure">{pick(les.explanation)}</p>
      </section>

      <section aria-labelledby="sit" className="mb-8">
        <h2 id="sit" className="mb-3 text-lg font-bold">{t("lesson.situation")}</h2>
        <figure className="sheet p-5 lg:p-6">
          <figcaption className="mb-2 text-sm text-ink-soft">{les.scenario.sender} · {les.scenario.channel.replace(/_/g, " ")}</figcaption>
          <blockquote className="font-serif text-[1.15rem] leading-[1.7]">{pick(les.scenario.message)}</blockquote>
        </figure>
        <p className="mt-2 text-xs text-ink-faint">{t("lesson.fictional")}</p>
      </section>

      <section aria-labelledby="dec" className="mb-8">
        <h2 id="dec" className="mb-1 text-lg font-bold">{t("lesson.decide")}</h2>
        <p className="mb-3">{pick(les.decision.prompt)}</p>
        <Choice name="decision" legend={pick(les.decision.prompt)} options={les.decision.options} value={choice}
          onChange={setChoice} correct={dec?.correct_option} disabled={!!dec} />
        {!user ? (
          <p className="mt-4 text-sm"><Link href="/login" className="text-sky underline">{t("lesson.signin")}</Link></p>
        ) : !dec && (
          <button type="button" className="btn btn-primary mt-4" disabled={!choice} onClick={() => choice && answer("decision", choice)}>{t("lesson.confirm")}</button>
        )}
        {dec && (
          <div role="status" className="mt-5 space-y-3">
            <p className={`font-bold ${dec.correct ? "text-clear" : "text-danger"}`}>{t(dec.correct ? "lesson.correct" : "lesson.incorrect")}</p>
            {choice && dec.feedback?.[choice] && <p>{pick(dec.feedback[choice])}</p>}
            <div className="rounded-[var(--radius-field)] bg-mark-soft p-4">
              <h3 className="font-semibold">{t("lesson.debrief")}</h3>
              <p className="mt-1">{pick(dec.debrief)}</p>
            </div>
          </div>
        )}
      </section>

      {dec && (
        <section aria-labelledby="trn" className="mb-8 border-t border-line pt-8">
          <h2 id="trn" className="mb-3 text-lg font-bold">{t("lesson.transfer")}</h2>
          {les.transfer.context && <blockquote className="sheet mb-3 p-4 font-serif text-[1.08rem]">{pick(les.transfer.context)}</blockquote>}
          <p className="mb-3">{pick(les.transfer.prompt)}</p>
          <Choice name="transfer" legend={pick(les.transfer.prompt)} options={les.transfer.options} value={trChoice}
            onChange={setTrChoice} correct={tr?.correct_option} disabled={!!tr} />
          {!tr && <button type="button" className="btn btn-primary mt-4" disabled={!trChoice} onClick={() => trChoice && answer("transfer", trChoice)}>{t("lesson.confirm")}</button>}
        </section>
      )}

      {tr && (
        <section role="status" className="rounded-[var(--radius-sheet)] bg-ink p-6 text-felt">
          <h2 className="text-xl font-bold">{t("lesson.complete")}</h2>
          <p className="mt-1 text-felt/80">{t(tr.correct ? "lesson.correct" : "lesson.incorrect")} · {t("lesson.review")}</p>
          {xp > 0 && <p className="mt-2 font-semibold text-mark">+{xp} {t("lesson.xp")}</p>}
          <Link href="/academy" className="btn mt-4 bg-felt text-ink">{t("lesson.back")}</Link>
        </section>
      )}
      <ErrorNote text={err} />
    </Page>
  );
}
