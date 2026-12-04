"use client";

import Link from "next/link";
import { Loading, Meter, NeedSignIn, Page } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Path = { recommendations: { lesson_key: string; title: L10n; minutes: number; reason: string; competency: string }[]; reviews_due: number };
type Progress = { level: { level: number; xp: number; progress: number; next_level_at: number }; streak: { current: number; freezes: number } };
type Profile = { diagnostic_taken: boolean; mastered_count: number };
type Quests = { daily: { key: string; title: L10n; progress: number; target: number; complete: boolean; claimed: boolean }[] };

export default function Dashboard() {
  const { t, pick, user, userLoaded } = useApp();
  const on = !!user;
  const path = useApi<Path>(on ? "/academy/path" : null);
  const prog = useApi<Progress>(on ? "/progress" : null);
  const prof = useApi<Profile>(on ? "/academy/profile" : null);
  const quests = useApi<Quests>(on ? "/quests" : null);
  if (!userLoaded) return <Page title={t("nav.dashboard")}><Loading /></Page>;
  if (!user) return <Page title={t("nav.dashboard")}><NeedSignIn /></Page>;
  const next = path.data?.recommendations[0];

  return (
    <Page title={`${t("dash.greeting")}, ${user.display_name}`} wide>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {prof.data && !prof.data.diagnostic_taken && (
            <section className="rounded-[var(--radius-sheet)] bg-mark-soft p-6">
              <p className="text-lg font-semibold prose-measure">{t("dash.diag")}</p>
              <Link href="/academy/diagnostic" className="btn btn-primary mt-4">{t("dash.diag.cta")}</Link>
            </section>
          )}
          {next && (
            <section aria-labelledby="next-t" className="sheet p-6">
              <h2 id="next-t" className="text-sm font-semibold text-ink-soft">{t("dash.next")}</h2>
              <p className="mt-1 text-xl font-bold">{pick(next.title)}</p>
              <p className="mt-1 text-sm text-ink-soft">{t(`ac.reason.${next.reason}` as DictKey)} · {next.minutes} {t("ac.min")}</p>
              <Link href={`/academy/lessons/${next.lesson_key}`} className="btn btn-primary mt-4">{t("lesson.continue")}</Link>
            </section>
          )}
          {!!path.data?.reviews_due && (
            <section className="sheet flex flex-wrap items-center justify-between gap-4 p-6">
              <p><strong className="text-xl">{path.data.reviews_due}</strong> {t("dash.reviews").toLowerCase()}</p>
              <Link href="/academy/review" className="btn btn-quiet">{t("dash.reviews.cta")}</Link>
            </section>
          )}
          <section aria-labelledby="q-t">
            <h2 id="q-t" className="mb-3 text-lg font-bold">{t("dash.quests")}</h2>
            <ul className="space-y-2">
              {quests.data?.daily.map((q) => (
                <li key={q.key} className="sheet flex items-center gap-4 px-4 py-3">
                  <span aria-hidden="true" className={`h-4 w-4 shrink-0 rounded-full ${q.complete ? "bg-clear" : "border-2 border-line"}`} />
                  <span className="flex-1">{pick(q.title)}</span>
                  <span className="text-sm text-ink-soft">{q.progress}/{q.target}</span>
                </li>
              ))}
            </ul>
            <Link href="/missions" className="mt-3 inline-block text-sm font-semibold text-sky underline">{t("nav.missions")}</Link>
          </section>
        </div>
        <aside className="space-y-6">
          {prog.data && (
            <dl className="grid grid-cols-2 gap-4">
              <div className="sheet p-5">
                <dt className="text-sm text-ink-soft">{t("dash.streak")}</dt>
                <dd className="text-3xl font-extrabold">{prog.data.streak.current}</dd>
              </div>
              <div className="sheet p-5">
                <dt className="text-sm text-ink-soft">{t("dash.level")}</dt>
                <dd className="text-3xl font-extrabold">{prog.data.level.level}</dd>
                <dd className="mt-2"><Meter value={prog.data.level.progress} label={t("dash.level")} /></dd>
                <dd className="mt-1 text-xs text-ink-soft">{prog.data.level.xp} / {prog.data.level.next_level_at} XP</dd>
              </div>
            </dl>
          )}
          <div className="sheet p-5">
            <h2 className="font-semibold">{t("check.title")}</h2>
            <Link href="/check" className="btn btn-primary mt-3 w-full">{t("check.submit")}</Link>
          </div>
        </aside>
      </div>
    </Page>
  );
}
