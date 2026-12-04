"use client";

import { Loading, Meter, NeedSignIn, Page, fmtDate } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type A = {
  attempts: number; accuracy: number | null; first_try_accuracy: number | null; lessons_completed: number;
  median_response_ms: number | null; weekly: { week: string; correct: number; total: number }[];
  top_mistakes: { competency: string; item: string; count: number }[];
  profile: { competencies: { id: string; name: L10n; p_known: number; accuracy: number | null; attempts: number; mastered: boolean; review_due: boolean; next_review_at: string | null; needs_remediation: boolean }[]; mastered_count: number };
};

const L = {
  attempts: { en: "Answers given", ru: "Ответов", kk: "Жауаптар" },
  accuracy: { en: "Accuracy", ru: "Точность", kk: "Дәлдік" },
  first: { en: "Right first time", ru: "С первого раза", kk: "Бірінші реттен" },
  lessons: { en: "Lessons completed", ru: "Пройдено уроков", kk: "Өтілген сабақ" },
  weekly: { en: "Correct answers by week", ru: "Верные ответы по неделям", kk: "Апталар бойынша дұрыс жауаптар" },
  skills: { en: "Skills", ru: "Навыки", kk: "Дағдылар" },
  review: { en: "next review", ru: "следующее повторение", kk: "келесі қайталау" },
  remed: { en: "needs another look", ru: "стоит повторить основы", kk: "негізін қайталау керек" },
  mistakes: { en: "Questions you found hardest", ru: "Самые трудные вопросы", kk: "Ең қиын сұрақтар" },
};

export default function Progress() {
  const { t, pick, lang, user, userLoaded } = useApp();
  const { data } = useApi<A>(user ? "/academy/analytics" : null);
  if (!userLoaded) return <Page title={t("ac.progress")}><Loading /></Page>;
  if (!user) return <Page title={t("ac.progress")}><NeedSignIn /></Page>;
  if (!data) return <Page title={t("ac.progress")}><Loading /></Page>;
  const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);
  const maxTotal = Math.max(1, ...data.weekly.map((w) => w.total));
  return (
    <Page title={t("ac.progress")} wide>
      <dl className="mb-10 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[[pick(L.attempts), data.attempts], [pick(L.accuracy), pct(data.accuracy)], [pick(L.first), pct(data.first_try_accuracy)], [pick(L.lessons), data.lessons_completed]].map(([k, v]) => (
          <div key={String(k)} className="sheet p-4"><dt className="text-sm text-ink-soft">{k}</dt><dd className="text-2xl font-extrabold">{v}</dd></div>
        ))}
      </dl>
      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="sk">
          <h2 id="sk" className="mb-4 text-lg font-bold">{pick(L.skills)}</h2>
          <ul className="space-y-4">
            {data.profile.competencies.map((c) => (
              <li key={c.id}>
                <div className="mb-1 flex justify-between gap-3"><span className="font-medium">{pick(c.name)}</span>
                  <span className="text-sm text-ink-soft">{c.mastered ? `✓ ${t("ac.mastered")}` : `${Math.round(c.p_known * 100)}%`}</span></div>
                <Meter value={c.p_known} label={pick(c.name)} />
                <p className="mt-1 text-xs text-ink-soft">
                  {c.needs_remediation ? pick(L.remed) : c.next_review_at ? `${pick(L.review)}: ${fmtDate(c.next_review_at, lang)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="wk">
          <h2 id="wk" className="mb-4 text-lg font-bold">{pick(L.weekly)}</h2>
          {data.weekly.length === 0 ? <p className="text-ink-soft">—</p> : (
            <table className="w-full text-sm">
              <caption className="sr-only">{pick(L.weekly)}</caption>
              <tbody>
                {data.weekly.map((w) => (
                  <tr key={w.week}>
                    <th scope="row" className="w-24 py-1.5 pr-3 text-left font-normal text-ink-soft">{w.week}</th>
                    <td className="py-1.5">
                      <div className="flex h-5 overflow-hidden rounded bg-line" style={{ width: `${(w.total / maxTotal) * 100}%` }} aria-hidden="true">
                        <div className="bg-brand" style={{ width: `${(w.correct / w.total) * 100}%` }} />
                      </div>
                    </td>
                    <td className="w-16 py-1.5 pl-3 text-right tabular-nums">{w.correct}/{w.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data.top_mistakes.length > 0 && (
            <>
              <h2 className="mb-2 mt-8 text-lg font-bold">{pick(L.mistakes)}</h2>
              <ul className="space-y-1 text-sm">
                {data.top_mistakes.map((m) => <li key={m.item}>{m.item.replace(/^dx:/, "").replace(/:(decision|transfer)$/, "")} — {m.count}×</li>)}
              </ul>
            </>
          )}
        </section>
      </div>
    </Page>
  );
}
