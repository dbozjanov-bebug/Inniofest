"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";
import { Loading, Meter, Stat, fmtDate } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { L10n, Verdict } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Progress = { level: { level: number; xp: number; next_level_at: number; progress: number }; streak: { current: number; longest: number };
  badges: { id: string; awarded_at: string }[]; badge_catalog: Record<string, L10n> };
type Profile = { diagnostic_taken: boolean; competencies: { id: string; mastered: boolean }[] };
type Analytics = { lessons_completed: number };
type Quest = { key: string; title: L10n; target: number; progress: number; complete: boolean; claimed: boolean; xp: number };
type Quests = { daily: Quest[] };
type PathT = { recommendations: { lesson_key: string; title: L10n; minutes: number; reason: string; competency: string }[]; reviews_due: number };
type Lesson = { key: string; objective: L10n };
type Hist = { enabled: boolean; items: { id: string; created_at: string; summary: { verdict: Verdict; verdict_label: string; input_type: string } }[] };
type Threat = { id: string; category: string; title: L10n; last_confirmed: string | null; verification_status: string; sources: { publisher?: string; title: string }[] };

function ScannerCard() {
  const { t } = useApp();
  const actions: [string, IconName, DictKey][] = [
    ["/app/scanner", "message", "check.mode.text"], ["/app/scanner/screenshot", "image", "check.mode.screenshot"], ["/app/scanner/link", "link", "check.mode.link"],
  ];
  return (
    <section aria-labelledby="scan-t" className="relative overflow-hidden rounded-[var(--radius-sheet)] bg-brand p-6 text-white lg:p-8">
      <h2 id="scan-t" className="text-2xl font-bold lg:text-[1.75rem]">{t("dash2.scan.title")}</h2>
      <p className="mt-2 text-mint">{t("dash2.scan.sub")}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {actions.map(([h, i, k]) => (
          <Link key={h} href={h} className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-field)] bg-white/10 px-4 text-sm font-medium hover:bg-white/20">
            <Icon name={i} className="h-4 w-4" />{t(k)}
          </Link>
        ))}
      </div>
      <Link href="/app/scanner" className="btn btn-lg mt-6 bg-mint text-brand hover:bg-white">{t("dash2.scan.cta")}<Icon name="arrow" className="h-4 w-4" /></Link>
    </section>
  );
}

function RadarPreview() {
  const { t, pick, lang } = useApp();
  const th = useApi<Threat[]>("/threats");
  return (
    <section aria-labelledby="radar-t" className="sheet p-5">
      <div className="flex items-center justify-between">
        <h2 id="radar-t" className="flex items-center gap-2 font-bold"><Icon name="radar" className="h-5 w-5 text-brand-2" />{t("dash2.radar")}</h2>
        <Link href="/app/radar" className="text-sm font-semibold text-sky hover:underline">{t("dash2.radar.all")}</Link>
      </div>
      {th.loading ? <Loading rows={2} /> : th.error ? <p className="mt-3 text-sm text-ink-soft">{t("dash2.partial")}</p> : (
        <ul className="mt-3 divide-y divide-line">
          {(th.data || []).slice(0, 3).map((x) => (
            <li key={x.id}>
              <Link href={`/app/radar/${x.id}`} className="block py-3 hover:text-brand">
                <p className="font-medium leading-snug">{pick(x.title)}</p>
                <p className="mt-1 text-xs text-ink-faint">
                  {t(`radar.status.${x.verification_status}` as DictKey)} · {t("radar.confirmed")}: {fmtDate(x.last_confirmed, lang)}
                  {x.sources[0] && <> · {t("common.source")}: {x.sources[0].publisher || x.sources[0].title}</>}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Guest() {
  const { t } = useApp();
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-5 py-7 lg:px-10 lg:py-10">
      <h1 className="text-[1.75rem] font-bold text-brand lg:text-3xl">{t("nav.overview")}</h1>
      <ScannerCard />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="sheet p-6">
          <p className="text-ink-soft">{t("dash2.guest")}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/register" className="btn btn-primary">{t("nav.register")}</Link>
            <Link href="/login" className="btn btn-quiet">{t("nav.signin")}</Link>
          </div>
        </section>
        <RadarPreview />
      </div>
    </div>
  );
}

export default function Overview() {
  const { t, pick, lang, user, userLoaded } = useApp();
  const on = !!user;
  const prog = useApi<Progress>(on ? "/progress" : null);
  const prof = useApi<Profile>(on ? "/academy/profile" : null);
  const an = useApi<Analytics>(on ? "/academy/analytics" : null);
  const quests = useApi<Quests>(on ? "/quests" : null);
  const path = useApi<PathT>(on ? "/academy/path" : null);
  const lessons = useApi<Lesson[]>(on ? "/academy/lessons" : null);
  const hist = useApi<Hist>(on ? "/me/history?limit=5" : null);

  if (!userLoaded) return <div className="mx-auto max-w-6xl px-5 py-10 lg:px-10"><Loading /></div>;
  if (!user) return <Guest />;

  const failed = [prog, prof, an, quests, path].some((x) => x.error);
  const retry = () => [prog, prof, an, quests, path, hist].forEach((x) => x.reload());
  const next = path.data?.recommendations[0];
  const objective = next && lessons.data?.find((l) => l.key === next.lesson_key)?.objective;
  const mission = quests.data?.daily.find((q) => !q.claimed) ?? null;
  const mastered = prof.data?.competencies.filter((c) => c.mastered).length ?? 0;
  const activity = [
    ...(prog.data?.badges || []).map((b) => ({ at: b.awarded_at, icon: "trophy" as IconName, label: t("dash2.activity.badge"), text: pick(prog.data!.badge_catalog[b.id]) })),
    ...(hist.data?.items || []).map((h) => ({ at: h.created_at, icon: "scan" as IconName, label: t("dash2.activity.check"), text: h.summary.verdict_label })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-7 lg:px-10 lg:py-10">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.75rem] font-bold text-brand lg:text-3xl">{t("dash2.welcome")}, {user.display_name}</h1>
          <p className="mt-2 text-ink-soft">{t("dash2.sub")}</p>
        </div>
        {prog.data && (
          <div className="min-w-56">
            <p className="flex justify-between text-sm"><span className="font-semibold">{t("dash.level")} {prog.data.level.level}</span>
              <span className="num text-ink-faint">{prog.data.level.xp}/{prog.data.level.next_level_at} XP</span></p>
            <div className="mt-1.5"><Meter value={prog.data.level.progress} label={t("dash.level")} /></div>
          </div>
        )}
      </header>

      {failed && (
        <p role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-[var(--radius-field)] bg-caution-soft px-4 py-3 text-sm text-caution">
          {t("dash2.partial")}<button type="button" onClick={retry} className="font-semibold underline">{t("common.retry")}</button>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <ScannerCard />

          {prof.data && !prof.data.diagnostic_taken && (
            <section className="flex flex-wrap items-center gap-4 rounded-[var(--radius-sheet)] border border-mark bg-mark-soft p-5">
              <Icon name="target" className="h-8 w-8 shrink-0 text-caution" />
              <p className="min-w-48 flex-1 font-medium">{t("dash.diag")}</p>
              <Link href="/app/academy/diagnostic" className="btn btn-primary">{t("land.edu.cta")}</Link>
            </section>
          )}

          <section aria-labelledby="prog-t">
            <h2 id="prog-t" className="mb-3 text-lg font-bold">{t("dash2.progress")}</h2>
            {!prog.data ? <Loading rows={1} /> : (
              <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <Stat icon="star" label={t("dash2.xp")} value={prog.data.level.xp} sub={`${prog.data.level.next_level_at - prog.data.level.xp} ${t("dash2.tonext")}`} />
                <Stat icon="flame" label={t("dash.streak")} value={prog.data.streak.current} sub={`${t("ach.longest")}: ${prog.data.streak.longest}`} />
                <Stat icon="book" label={t("dash2.lessons")} value={an.data?.lessons_completed ?? "—"} />
                <Stat icon="shield" label={t("dash2.mastered")} value={`${mastered}/${prof.data?.competencies.length ?? 8}`} />
              </dl>
            )}
            <p className="mt-2 text-xs text-ink-faint">{t("dash2.progress.note")}</p>
          </section>

          <section aria-labelledby="act-t" className="sheet p-5">
            <h2 id="act-t" className="font-bold">{t("dash2.activity")}</h2>
            {activity.length ? (
              <ul className="mt-3 divide-y divide-line">
                {activity.map((a, i) => (
                  <li key={i} className="flex items-center gap-3 py-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-brand"><Icon name={a.icon} className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1"><span className="block text-xs text-ink-faint">{a.label}</span><span className="block truncate font-medium">{a.text}</span></span>
                    <span className="text-xs text-ink-faint">{fmtDate(a.at, lang)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-ink-soft">{t("dash2.activity.empty")}</p>}
            {hist.data && !hist.data.enabled && (
              <p className="mt-3 text-xs text-ink-faint">{t("dash2.activity.hist")} <Link href="/app/settings" className="text-sky underline">{t("nav.settings")}</Link></p>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section aria-labelledby="mis-t" className="sheet p-5">
            <h2 id="mis-t" className="flex items-center gap-2 font-bold"><Icon name="target" className="h-5 w-5 text-brand-2" />{t("dash2.mission")}</h2>
            {!quests.data ? <Loading rows={1} /> : mission ? (
              <>
                <p className="mt-3 text-lg font-semibold">{pick(mission.title)}</p>
                <div className="mt-3"><Meter value={mission.progress / mission.target} label={pick(mission.title)} /></div>
                <p className="num mt-1.5 flex justify-between text-sm text-ink-soft"><span>{mission.progress}/{mission.target}</span><span>{t("dash2.reward")}: {mission.xp} XP</span></p>
                <Link href="/app/challenges" className="btn btn-quiet mt-4 w-full">{mission.complete ? t("q.claim") : t("dash2.mission.all")}</Link>
              </>
            ) : <p className="mt-3 text-sm text-ink-soft">{t("dash2.mission.done")}</p>}
          </section>

          <section aria-labelledby="les-t" className="sheet p-5">
            <h2 id="les-t" className="flex items-center gap-2 font-bold"><Icon name="book" className="h-5 w-5 text-brand-2" />{t("dash2.lesson")}</h2>
            {!path.data ? <Loading rows={1} /> : next ? (
              <>
                <p className="mt-3 text-lg font-semibold leading-snug">{pick(next.title)}</p>
                {objective && <p className="mt-1.5 text-sm text-ink-soft">{pick(objective)}</p>}
                <p className="mt-2 text-xs text-ink-faint">{t(`ac.reason.${next.reason}` as DictKey)} · {next.minutes} {t("ac.min")}</p>
                <Link href={`/app/academy/lessons/${next.lesson_key}`} className="btn btn-primary mt-4 w-full">{t("dash2.lesson.start")}</Link>
              </>
            ) : <p className="mt-3 text-sm text-ink-soft">{t("dash2.lesson.none")}</p>}
            {!!path.data?.reviews_due && (
              <Link href="/app/academy/review" className="mt-3 flex items-center justify-between rounded-[var(--radius-field)] bg-accent-soft px-3 py-2.5 text-sm font-medium text-brand">
                {t("dash.reviews")}: {path.data.reviews_due}<Icon name="chevron" className="h-4 w-4" />
              </Link>
            )}
          </section>

          <RadarPreview />
        </aside>
      </div>
    </div>
  );
}
