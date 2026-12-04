"use client";

import { Loading, Meter, NeedSignIn, Page, fmtDate } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type P = { level: { level: number; xp: number; progress: number; next_level_at: number };
  streak: { current: number; longest: number; freezes: number; max_freezes: number };
  badges: { id: string; awarded_at: string }[]; badge_catalog: Record<string, L10n> };

function Badge({ earned }: { earned: boolean }) {
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0" aria-hidden="true">
      <path d="M20 3 35 11v18L20 37 5 29V11Z" fill={earned ? "var(--color-mark)" : "none"} stroke={earned ? "var(--color-ink)" : "var(--color-line)"} strokeWidth="2.5" />
      {earned && <path d="m13 20 5 5 9-10" fill="none" stroke="var(--color-ink)" strokeWidth="3" />}
    </svg>
  );
}

export default function Achievements() {
  const { t, pick, lang, user, userLoaded } = useApp();
  const { data } = useApi<P>(user ? "/progress" : null);
  if (!userLoaded) return <Page title={t("ach.title")}><Loading /></Page>;
  if (!user) return <Page title={t("ach.title")}><NeedSignIn /></Page>;
  if (!data) return <Page title={t("ach.title")}><Loading /></Page>;
  const earned = new Map(data.badges.map((b) => [b.id, b.awarded_at]));
  const ids = Object.keys(data.badge_catalog).sort((a, b) => Number(earned.has(b)) - Number(earned.has(a)));
  return (
    <Page title={t("ach.title")} wide>
      <dl className="mb-10 grid gap-4 md:grid-cols-3">
        <div className="sheet p-5"><dt className="text-sm text-ink-soft">{t("dash.level")}</dt><dd className="text-3xl font-extrabold">{data.level.level}</dd>
          <dd className="mt-2"><Meter value={data.level.progress} label={t("dash.level")} /></dd><dd className="mt-1 text-xs text-ink-soft">{data.level.xp} / {data.level.next_level_at} XP</dd></div>
        <div className="sheet p-5"><dt className="text-sm text-ink-soft">{t("dash.streak")}</dt><dd className="text-3xl font-extrabold">{data.streak.current}</dd>
          <dd className="mt-1 text-xs text-ink-soft">{t("ach.longest")}: {data.streak.longest}</dd></div>
        <div className="sheet p-5"><dt className="text-sm text-ink-soft">{t("ach.freezes")}</dt><dd className="text-3xl font-extrabold">{data.streak.freezes}/{data.streak.max_freezes}</dd>
          <dd className="mt-1 text-xs text-ink-soft">{t("ach.freezes.d")}</dd></div>
      </dl>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ids.map((id) => {
          const at = earned.get(id);
          const name = pick(data.badge_catalog[id]);
          const comp = id.startsWith("mastery_") && id !== "mastery_challenge" ? id.slice(8).replace(/_/g, " ") : null;
          return (
            <li key={id} className={`flex items-center gap-3 rounded-[var(--radius-sheet)] border p-4 ${at ? "border-ink bg-felt" : "border-line text-ink-soft"}`}>
              <Badge earned={!!at} />
              <div>
                <p className="font-semibold">{name}{comp ? `: ${comp}` : ""}</p>
                <p className="text-xs">{at ? fmtDate(at, lang) : t("ach.locked")}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
