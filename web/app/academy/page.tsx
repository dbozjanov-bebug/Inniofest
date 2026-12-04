"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Loading, Meter, Page } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Comp = { id: string; order: number; name: L10n; summary: L10n };
type Lesson = { key: string; competency: string; difficulty: number; title: L10n; objective: L10n; minutes: number; completed: boolean };
type Profile = { diagnostic_taken: boolean; competencies: { id: string; p_known: number; mastered: boolean; needs_remediation: boolean; review_due: boolean }[] };
type Path = { recommendations: { lesson_key: string; title: L10n; minutes: number; reason: string }[]; reviews_due: number };

function Inner() {
  const { t, pick, user } = useApp();
  const focus = useSearchParams().get("competency");
  const comps = useApi<Comp[]>("/academy/competencies");
  const lessons = useApi<Lesson[]>("/academy/lessons");
  const profile = useApi<Profile>(user ? "/academy/profile" : null);
  const path = useApi<Path>(user ? "/academy/path" : null);
  if (!comps.data || !lessons.data) return <Loading />;
  const prof = new Map(profile.data?.competencies.map((c) => [c.id, c]) ?? []);
  const ordered = [...comps.data].sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : a.order - b.order));

  return (
    <>
      <div className="mb-10 flex flex-wrap gap-3">
        {user && profile.data && !profile.data.diagnostic_taken && <Link href="/academy/diagnostic" className="btn btn-primary">{t("dash.diag.cta")}</Link>}
        {user && !!path.data?.reviews_due && <Link href="/academy/review" className="btn btn-quiet">{t("dash.reviews")}: {path.data.reviews_due}</Link>}
        {user && <Link href="/academy/progress" className="btn btn-quiet">{t("ac.progress")}</Link>}
        {!user && <p className="text-sm text-ink-soft">{t("lesson.signin")} <Link href="/register" className="text-sky underline">{t("auth.register.cta")}</Link></p>}
      </div>

      {user && path.data && path.data.recommendations.length > 0 && (
        <section aria-labelledby="rec" className="mb-12">
          <h2 id="rec" className="mb-4 text-xl font-bold">{t("ac.path")}</h2>
          <ol className="grid gap-3 md:grid-cols-3">
            {path.data.recommendations.slice(0, 3).map((r, i) => (
              <li key={r.lesson_key}>
                <Link href={`/academy/lessons/${r.lesson_key}`}
                  className={`block h-full rounded-[var(--radius-sheet)] p-5 ${i === 0 ? "bg-ink text-felt" : "sheet hover:border-ink-soft"}`}>
                  <span className={`text-sm ${i === 0 ? "text-mark" : "text-ink-soft"}`}>{t(`ac.reason.${r.reason}` as DictKey)}</span>
                  <span className="mt-1 block text-lg font-semibold leading-snug">{pick(r.title)}</span>
                  <span className={`mt-2 block text-sm ${i === 0 ? "text-felt/75" : "text-ink-soft"}`}>{r.minutes} {t("ac.min")}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="all">
        <h2 id="all" className="mb-4 text-xl font-bold">{t("ac.all")}</h2>
        <div className="divide-y divide-line border-y border-line">
          {ordered.map((c) => {
            const st = prof.get(c.id);
            return (
              <div key={c.id} id={c.id} className={`grid gap-4 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] ${c.id === focus ? "bg-mark-soft/60 -mx-3 px-3 rounded" : ""}`}>
                <div>
                  <h3 className="text-lg font-bold">{pick(c.name)}</h3>
                  <p className="mt-1 text-sm text-ink-soft">{pick(c.summary)}</p>
                  {st && (
                    <div className="mt-3 max-w-xs">
                      <Meter value={st.p_known} label={`${pick(c.name)}: ${t("ac.knowledge")}`} />
                      <p className="mt-1 text-xs text-ink-soft">
                        {st.mastered ? t("ac.mastered") : `${Math.round(st.p_known * 100)}% ${t("ac.knowledge")}`}
                      </p>
                    </div>
                  )}
                </div>
                <ul className="space-y-2">
                  {lessons.data!.filter((l) => l.competency === c.id).map((l) => (
                    <li key={l.key}>
                      <Link href={`/academy/lessons/${l.key}`} className="group flex items-baseline justify-between gap-4 rounded-[var(--radius-field)] px-3 py-2 hover:bg-felt">
                        <span>
                          <span className="font-medium group-hover:underline">{pick(l.title)}</span>
                          <span className="ml-2 text-sm text-ink-faint">{t(`ac.level${l.difficulty}` as DictKey)}</span>
                        </span>
                        <span className="shrink-0 text-sm text-ink-soft">{l.completed ? `✓ ${t("ac.done")}` : `${l.minutes} ${t("ac.min")}`}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

export default function Academy() {
  const { t } = useApp();
  return (
    <Page title={t("ac.title")} lede={t("ac.lede")} wide>
      <Suspense><Inner /></Suspense>
    </Page>
  );
}
