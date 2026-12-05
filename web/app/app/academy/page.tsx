"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { COMP_ICON, Icon } from "@/components/Icon";
import { ErrorNote, Loading, Meter, Page } from "@/components/ui";
import { errText, useApp } from "@/lib/app-context";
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
  const [only, setOnly] = useState<string>("");

  if ((comps.error && !comps.data) || (lessons.error && !lessons.data)) return (
    <div className="space-y-3"><ErrorNote text={errText(t, comps.error ?? lessons.error ?? "generic")} />
      <button type="button" className="btn btn-quiet" onClick={() => { comps.reload(); lessons.reload(); }}>{t("common.retry")}</button></div>
  );
  if (!comps.data || !lessons.data) return <Loading rows={4} />;
  const prof = new Map(profile.data?.competencies.map((c) => [c.id, c]) ?? []);
  const ordered = [...comps.data].sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : a.order - b.order));
  const needDiag = user && profile.data && !profile.data.diagnostic_taken;
  const total = lessons.data.length;
  const doneAll = lessons.data.filter((l) => l.completed).length;
  const mastered = profile.data?.competencies.filter((c) => c.mastered).length ?? 0;
  const visible = only ? ordered.filter((c) => c.id === only) : ordered;

  return (
    <>
      {needDiag && (
        <section className="mb-8 flex flex-col gap-4 rounded-[var(--radius-sheet)] bg-brand-2 p-6 text-white sm:flex-row sm:items-center sm:justify-between lg:p-7">
          <div>
            <h2 className="text-xl font-bold text-white">{t("ac2.diag.title")}</h2>
            <p className="mt-1 max-w-xl text-mint">{t("ac2.diag.text")}</p>
          </div>
          <Link href="/app/academy/diagnostic" className="btn btn-lg shrink-0 bg-white text-brand-2 hover:bg-mint">{t("ac2.diag.cta")}</Link>
        </section>
      )}

      <div className="mb-8 flex flex-wrap gap-3">
        {user && !!path.data?.reviews_due && (
          <Link href="/app/academy/review" className="btn btn-primary"><Icon name="history" className="h-4 w-4" />{t("dash.reviews")}: {path.data.reviews_due}</Link>
        )}
        {user && <Link href="/app/academy/path" className="btn btn-quiet"><Icon name="target" className="h-4 w-4" />{t("ac.progress")}</Link>}
        {user && <Link href="/app/simulator" className="btn btn-quiet"><Icon name="play" className="h-4 w-4" />{t("chal.sim.title")}</Link>}
        {!user && (
          <p className="flex flex-wrap items-center gap-3 rounded-[var(--radius-field)] bg-accent-soft px-4 py-3 text-sm text-ink">
            {t("ac2.guest")} <Link href="/register" className="font-semibold text-brand underline">{t("nav.register")}</Link>
          </p>
        )}
      </div>

      {user && path.data && path.data.recommendations.length > 0 && (
        <section aria-labelledby="rec" className="mb-10">
          <h2 id="rec" className="mb-4 text-xl font-bold">{t("ac.path")}</h2>
          <ol className="grid gap-3 md:grid-cols-3">
            {path.data.recommendations.slice(0, 3).map((r, i) => (
              <li key={r.lesson_key}>
                <Link href={`/app/academy/lessons/${r.lesson_key}`}
                  className={`flex h-full flex-col rounded-[var(--radius-sheet)] p-5 ${i === 0 ? "bg-brand text-white hover:bg-brand-2" : "tile"}`}>
                  <span className={`text-sm font-medium ${i === 0 ? "text-mint" : "text-brand-2"}`}>{t(`ac.reason.${r.reason}` as DictKey)}</span>
                  <span className="mt-1 block font-display text-lg font-semibold leading-snug">{pick(r.title)}</span>
                  <span className={`mt-auto pt-3 text-sm ${i === 0 ? "text-white/80" : "text-ink-faint"}`}>{r.minutes} {t("ac.min")}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="all">
        <div className="mb-6 grid gap-6 border-y border-line py-5 sm:grid-cols-2">
          <div>
            <p className="text-sm text-ink-soft">{t("ac3.lessons.of").replace("{n}", String(doneAll)).replace("{m}", String(total))}</p>
            <div className="mt-2"><Meter value={total ? doneAll / total : 0} label={t("ac2.lessons")} /></div>
          </div>
          {user && profile.data && (
            <div>
              <p className="text-sm text-ink-soft">{t("ac3.skills.of").replace("{n}", String(mastered)).replace("{m}", String(comps.data.length))}</p>
              <div className="mt-2"><Meter value={comps.data.length ? mastered / comps.data.length : 0} label={t("ac.mastered")} /></div>
            </div>
          )}
        </div>
        <h2 id="all" className="mb-4 text-xl font-bold">{t("ac2.courses")}</h2>
        <div role="group" aria-label={t("ac2.courses")} className="mb-6 flex flex-wrap gap-2">
          {[{ id: "", label: t("radar.cat.all") }, ...ordered.map((c) => ({ id: c.id, label: pick(c.name) }))].map((c) => (
            <button key={c.id || "all"} type="button" aria-pressed={only === c.id} onClick={() => setOnly(c.id)}
              className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium transition-colors ${only === c.id ? "bg-ink text-white" : "bg-felt text-ink ring-1 ring-line hover:ring-line-strong"}`}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {visible.map((c) => {
            const st = prof.get(c.id);
            const ls = lessons.data!.filter((l) => l.competency === c.id);
            const done = ls.filter((l) => l.completed).length;
            return (
              <article key={c.id} id={c.id} aria-labelledby={`c-${c.id}`}
                className={`sheet flex flex-col p-5 transition-shadow hover:shadow-[var(--shadow-lift)] lg:p-6 ${c.id === focus ? "ring-2 ring-mark" : ""}`}>
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-field)] bg-accent-soft text-brand">
                    <Icon name={COMP_ICON[c.id] ?? "book"} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 id={`c-${c.id}`} className="text-lg font-bold">{pick(c.name)}</h3>
                    <p className="mt-0.5 text-sm text-ink-soft">{pick(c.summary)}</p>
                  </div>
                  {st?.mastered && <span className="chip bg-clear-soft text-clear"><Icon name="check" className="h-3.5 w-3.5" />{t("ac.mastered")}</span>}
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <Meter value={ls.length ? done / ls.length : 0} label={`${pick(c.name)}: ${t("ac2.lessons")}`} />
                    <p className="num mt-1 text-xs text-ink-faint">{done}/{ls.length} {t("ac2.lessons")}</p>
                  </div>
                  {st && (
                    <div>
                      <Meter value={st.p_known} label={`${pick(c.name)}: ${t("ac.knowledge")}`} />
                      <p className="num mt-1 text-xs text-ink-faint">{Math.round(st.p_known * 100)}% {t("ac.knowledge")}</p>
                    </div>
                  )}
                </div>
                <ul className="mt-4 divide-y divide-line border-t border-line">
                  {ls.map((l) => (
                    <li key={l.key}>
                      <Link href={`/app/academy/lessons/${l.key}`} className="group flex items-center justify-between gap-4 py-3">
                        <span className="min-w-0">
                          <span className="font-medium group-hover:text-brand-2 group-hover:underline">{pick(l.title)}</span>
                          <span className="ml-2 text-sm text-ink-faint">{t(`ac.level${l.difficulty}` as DictKey)}</span>
                        </span>
                        <span className={`flex shrink-0 items-center gap-1 text-sm ${l.completed ? "text-clear" : "text-ink-soft"}`}>
                          {l.completed ? <><Icon name="check" className="h-4 w-4" />{t("ac.done")}</> : <>{l.minutes} {t("ac.min")}<Icon name="chevron" className="h-4 w-4" /></>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </article>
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
