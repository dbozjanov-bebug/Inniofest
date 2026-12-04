"use client";

import { use, useState } from "react";
import { Choice } from "@/components/Choice";
import { ErrorNote, Loading, Page } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { L10n, Option } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Sc = { key: string; mode: string; title: L10n; competency: string;
  segments?: Record<string, string[]>; flag_count?: number;
  situation?: L10n; options?: Option[];
  messages?: { from: "them" | "me"; text: L10n }[]; question?: L10n;
  stages?: { situation: L10n; options: Option[] }[] };
type Res = { score: number; passed: boolean; debrief: L10n; events: { xp: number; badges: string[] };
  flagged?: number[]; missed?: number[]; false_alarms?: number[]; correct_option?: string; outcomes?: Record<string, L10n>;
  answer_index?: number; correct_options?: string[]; stage_results?: boolean[] };

export default function Scenario({ params }: { params: Promise<{ key: string }> }) {
  const { key } = use(params);
  const { t, pick, lang } = useApp();
  const { data: s, error } = useApi<Sc>(`/simulator/scenarios/${key}`);
  const [sel, setSel] = useState<number[]>([]);
  const [choice, setChoice] = useState<string | null>(null);
  const [idx, setIdx] = useState<number | null>(null);
  const [stage, setStage] = useState(0);
  const [choices, setChoices] = useState<string[]>([]);
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (error) return <Page title={t("sim.title")}><ErrorNote text={errText(t, error)} /></Page>;
  if (!s) return <Page title={t("sim.title")}><Loading /></Page>;

  async function submit(answer: object) {
    try { setRes(await api<Res>(`/simulator/scenarios/${key}`, { body: answer })); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  }

  let body: React.ReactNode = null;
  if (s.mode === "spot_red_flag" && s.segments) {
    const segs = s.segments[lang] ?? s.segments.en;
    body = (
      <>
        <p className="mb-3">{t("sim.tapflags")} <strong>{s.flag_count}</strong> {t("sim.flags")}.</p>
        <div className="sheet p-5 font-serif text-[1.15rem] leading-[2.1]">
          {segs.map((txt, i) => {
            const on = sel.includes(i);
            const missed = res?.missed?.includes(i);
            const fa = res?.false_alarms?.includes(i);
            const hit = res && on && !fa;
            if (!txt.trim()) return <span key={i}>{txt}</span>;
            return (
              <button key={i} type="button" aria-pressed={on} disabled={!!res}
                onClick={() => setSel(on ? sel.filter((x) => x !== i) : [...sel, i])}
                title={missed ? t("sim.missed") : fa ? t("sim.falsealarm") : undefined}
                className={`rounded-sm px-0.5 text-left underline decoration-dotted decoration-ink-faint underline-offset-4 ${
                  hit ? "mark-evidence no-underline" : missed ? "bg-danger-soft outline outline-2 outline-danger" : fa ? "line-through decoration-danger" : on ? "mark-evidence no-underline" : "hover:bg-mark-soft"}`}>
                {txt}
              </button>
            );
          })}
        </div>
        {!res && <button type="button" className="btn btn-primary mt-4" disabled={!sel.length} onClick={() => submit({ lang, selected: sel })}>{t("sim.check")}</button>}
      </>
    );
  } else if (s.mode === "decision" && s.options) {
    body = (
      <>
        <blockquote className="sheet mb-4 p-5 font-serif text-[1.1rem] leading-relaxed">{pick(s.situation)}</blockquote>
        <Choice name="d" legend={pick(s.title)} options={s.options} value={choice} onChange={setChoice} correct={res?.correct_option} disabled={!!res} />
        {res && choice && res.outcomes?.[choice] && <p className="mt-3">{pick(res.outcomes[choice])}</p>}
        {!res && <button type="button" className="btn btn-primary mt-4" disabled={!choice} onClick={() => submit({ choice })}>{t("lesson.confirm")}</button>}
      </>
    );
  } else if (s.mode === "conversation" && s.messages) {
    body = (
      <>
        <p className="mb-3 font-medium">{pick(s.question)}</p>
        <ol className="space-y-2">
          {s.messages.map((m, i) => {
            const right = res && i === res.answer_index;
            const wrong = res && i === idx && i !== res.answer_index;
            return (
              <li key={i} className={m.from === "me" ? "pl-10 text-right" : "pr-10"}>
                <button type="button" disabled={!!res} aria-pressed={idx === i} onClick={() => setIdx(i)}
                  className={`inline-block rounded-[var(--radius-sheet)] border-[1.5px] px-4 py-2.5 text-left font-serif text-[1.05rem] ${
                    right ? "border-clear bg-clear-soft" : wrong ? "border-danger bg-danger-soft" : idx === i ? "border-ink bg-mark-soft" : m.from === "me" ? "border-line bg-paper" : "border-line bg-felt"}`}>
                  {pick(m.text)}
                </button>
              </li>
            );
          })}
        </ol>
        {!res && <button type="button" className="btn btn-primary mt-4" disabled={idx === null} onClick={() => submit({ index: idx })}>{t("lesson.confirm")}</button>}
      </>
    );
  } else if (s.mode === "multi_stage" && s.stages) {
    const st = s.stages[Math.min(stage, s.stages.length - 1)];
    body = res ? (
      <ol className="space-y-3">
        {s.stages.map((x, i) => (
          <li key={i} className={`sheet p-4 ${res.stage_results?.[i] ? "border-clear" : "border-danger"}`}>
            <p className="text-sm text-ink-soft">{t("sim.stage")} {i + 1}</p>
            <p className="font-serif">{pick(x.situation)}</p>
            <p className="mt-1 text-sm"><strong>{res.stage_results?.[i] ? "✓" : "✗"}</strong> {pick(x.options.find((o) => o.id === res.correct_options?.[i])?.text)}</p>
          </li>
        ))}
      </ol>
    ) : (
      <>
        <p className="mb-2 text-sm text-ink-soft" aria-live="polite">{t("sim.stage")} {stage + 1} / {s.stages.length}</p>
        <blockquote className="sheet mb-4 p-5 font-serif text-[1.1rem] leading-relaxed">{pick(st.situation)}</blockquote>
        <Choice key={stage} name={`s${stage}`} legend={pick(st.situation)} options={st.options} value={choices[stage] ?? null}
          onChange={(v) => { const c = [...choices]; c[stage] = v; setChoices(c); }} />
        <button type="button" className="btn btn-primary mt-4" disabled={!choices[stage]} onClick={() => {
          if (stage < s.stages!.length - 1) setStage(stage + 1); else submit({ choices });
        }}>{stage < s.stages.length - 1 ? t("lesson.continue") : t("lesson.confirm")}</button>
      </>
    );
  }

  return (
    <Page title={pick(s.title)} lede={`${t(`sim.mode.${s.mode}` as DictKey)}. ${t("lesson.fictional")}`}>
      {body}
      {res && (
        <section role="status" className="mt-6 space-y-3">
          <p className="font-bold">{t("sim.score")}: {Math.round(res.score * 100)}% — {t(res.passed ? "sim.passed" : "sim.notpassed")}{res.events.xp ? ` · +${res.events.xp} XP` : ""}</p>
          <div className="rounded-[var(--radius-field)] bg-mark-soft p-4">
            <h2 className="font-semibold">{t("lesson.debrief")}</h2>
            <p className="mt-1">{pick(res.debrief)}</p>
          </div>
        </section>
      )}
      <ErrorNote text={err} />
    </Page>
  );
}
