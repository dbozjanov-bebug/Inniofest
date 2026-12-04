"use client";

import Link from "next/link";
import { useState } from "react";
import { Choice } from "@/components/Choice";
import { ErrorNote, Loading, Meter, NeedSignIn, Page } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { L10n, Option } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Item = { key: string; competency: string; context?: L10n; prompt: L10n; options: Option[] };
type Result = { profile: { competencies: { id: string; name: L10n; p_known: number }[] }; xp: number };

export default function Diagnostic() {
  const { t, pick, user, userLoaded } = useApp();
  const { data } = useApi<{ items: Item[] }>("/academy/diagnostic");
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!userLoaded) return <Page title={t("diag.title")}><Loading /></Page>;
  if (!user) return <Page title={t("diag.title")} lede={t("diag.lede")}><NeedSignIn /></Page>;
  if (!data) return <Page title={t("diag.title")}><Loading /></Page>;
  const items = data.items;
  const it = items[i];

  async function finish() {
    try {
      setRes(await api<Result>("/academy/diagnostic", { body: { answers } }));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "generic";
      setErr(code === "diagnostic_already_taken" ? t("diag.taken") : errText(t, code));
    }
  }

  if (res) {
    return (
      <Page title={t("diag.done")}>
        <ul className="space-y-4">
          {res.profile.competencies.map((c) => (
            <li key={c.id}>
              <div className="mb-1 flex justify-between gap-4"><span className="font-medium">{pick(c.name)}</span><span className="text-sm text-ink-soft">{Math.round(c.p_known * 100)}%</span></div>
              <Meter value={c.p_known} label={pick(c.name)} />
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-ink-soft">+{res.xp} XP</p>
        <Link href="/academy" className="btn btn-primary mt-4">{t("ac.path")}</Link>
      </Page>
    );
  }

  return (
    <Page title={t("diag.title")} lede={t("diag.lede")}>
      <p className="mb-2 text-sm text-ink-soft" aria-live="polite">{t("diag.question")} {i + 1} {t("diag.of")} {items.length}</p>
      <Meter value={(i + 1) / items.length} label={t("diag.title")} />
      <div className="mt-6">
        {it.context && <blockquote className="sheet mb-4 p-4 font-serif text-[1.08rem] leading-relaxed">{pick(it.context)}</blockquote>}
        <p className="mb-3 text-lg font-medium">{pick(it.prompt)}</p>
        <Choice key={it.key} name={it.key} legend={pick(it.prompt)} options={it.options} value={answers[it.key] ?? null}
          onChange={(v) => setAnswers({ ...answers, [it.key]: v })} />
      </div>
      <div className="mt-6 flex gap-3">
        {i > 0 && <button type="button" className="btn btn-quiet" onClick={() => setI(i - 1)}>{t("common.back")}</button>}
        {i < items.length - 1 ? (
          <button type="button" className="btn btn-primary" disabled={!answers[it.key]} onClick={() => setI(i + 1)}>{t("lesson.continue")}</button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={Object.keys(answers).length < items.length} onClick={finish}>{t("diag.finish")}</button>
        )}
      </div>
      <ErrorNote text={err} />
    </Page>
  );
}
