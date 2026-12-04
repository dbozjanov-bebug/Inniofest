"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { COMP_ICON, Icon, type IconName } from "@/components/Icon";
import { ErrorNote, Loading, Meter, NeedSignIn, Page, Stat } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Prefs = { display_name: string; age_group: string; daily_goal_minutes: number };
type Progress = { level: { level: number; xp: number; progress: number; next_level_at: number }; streak: { current: number; longest: number }; badges: unknown[] };
type AProfile = { diagnostic_taken: boolean; competencies: { id: string; name: L10n; p_known: number; mastered: boolean }[] };

const LINKS: { href: string; key: DictKey; icon: IconName }[] = [
  { href: "/app/history", key: "hist.title", icon: "history" },
  { href: "/app/challenges", key: "chal.title", icon: "trophy" },
  { href: "/app/family", key: "nav.family", icon: "family" },
  { href: "/app/settings", key: "set2.title", icon: "settings" },
];

export default function Profile() {
  const { t, pick, user, userLoaded, refreshUser } = useApp();
  const prefs = useApi<Prefs>(user ? "/me/preferences" : null);
  const prog = useApi<Progress>(user ? "/progress" : null);
  const ap = useApi<AProfile>(user ? "/academy/profile" : null);
  const [p, setP] = useState<Prefs | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (prefs.data) setP(prefs.data); }, [prefs.data]);

  if (!userLoaded) return <Page title={t("prof.title")}><Loading /></Page>;
  if (!user) return <Page title={t("prof.title")}><NeedSignIn /></Page>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    setErr(null); setMsg(null); setBusy(true);
    try {
      await api("/me/preferences", { method: "PATCH", body: { display_name: p.display_name.trim(), age_group: p.age_group, daily_goal_minutes: p.daily_goal_minutes } });
      await refreshUser(); setMsg(t("priv.saved"));
    } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
    finally { setBusy(false); }
  }

  const name = p?.display_name || user.email;
  return (
    <Page title={t("prof.title")} lede={t("prof2.sub")} wide>
      <section className="mb-8 flex flex-wrap items-center gap-5 rounded-[var(--radius-sheet)] bg-brand p-6 text-white lg:p-7">
        <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-full bg-mint font-display text-2xl font-bold text-brand">
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-2xl font-bold">{name}</p>
          <p className="truncate text-mint">{user.email}</p>
        </div>
        {prog.data && <span className="chip bg-white/10 text-white"><Icon name="star" className="h-3.5 w-3.5 text-mint" />{t("dash.level")} {prog.data.level.level}</span>}
      </section>

      {prog.data && (
        <div className="mb-8 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat icon="star" label="XP" value={prog.data.level.xp} sub={`${t("dash.level")} ${prog.data.level.level}`}>
            <Meter value={prog.data.level.progress} label={t("dash.level")} />
          </Stat>
          <Stat icon="flame" label={t("dash.streak")} value={prog.data.streak.current} sub={`${t("ach.longest")}: ${prog.data.streak.longest}`} />
          <Stat icon="trophy" label={t("chal.badges")} value={prog.data.badges.length} />
          <Stat icon="check" label={t("ac.mastered")} value={`${ap.data?.competencies.filter((c) => c.mastered).length ?? 0}/8`} />
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-labelledby="sk" className="sheet p-5 lg:p-6">
          <h2 id="sk" className="mb-4 text-xl font-bold">{t("prof2.skills")}</h2>
          {!ap.data ? (ap.error ? <ErrorNote text={errText(t, ap.error)} /> : <Loading rows={3} />) : !ap.data.diagnostic_taken ? (
            <div className="space-y-3"><p className="text-ink-soft">{t("prof2.skills.none")}</p>
              <Link href="/app/academy/diagnostic" className="btn btn-primary">{t("ac2.diag.cta")}</Link></div>
          ) : (
            <ul className="space-y-4">
              {ap.data.competencies.map((c) => (
                <li key={c.id} className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-field)] bg-accent-soft text-brand"><Icon name={COMP_ICON[c.id] ?? "book"} className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2 text-sm"><span className="truncate font-medium">{pick(c.name)}</span>
                      <span className="num shrink-0 text-ink-faint">{c.mastered ? t("ac.mastered") : `${Math.round(c.p_known * 100)}%`}</span></div>
                    <div className="mt-1.5"><Meter value={c.p_known} label={pick(c.name)} /></div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="ab" className="sheet p-5 lg:p-6">
            <h2 id="ab" className="mb-4 text-xl font-bold">{t("prof2.about")}</h2>
            {!p ? <Loading rows={3} /> : (
              <form className="space-y-4" onSubmit={save}>
                <div><label htmlFor="dn" className="lbl">{t("auth.name")}</label>
                  <input id="dn" className="field" required maxLength={60} value={p.display_name} onChange={(e) => setP({ ...p, display_name: e.target.value })} /></div>
                <div><label htmlFor="age" className="lbl">{t("auth.age")}</label>
                  <select id="age" className="field" value={p.age_group} onChange={(e) => setP({ ...p, age_group: e.target.value })}>
                    {(["teen", "adult", "senior"] as const).map((a) => <option key={a} value={a}>{t(`auth.age.${a}`)}</option>)}</select></div>
                <div><label htmlFor="goal" className="lbl">{t("prof.goal")}</label>
                  <select id="goal" className="field" value={p.daily_goal_minutes} onChange={(e) => setP({ ...p, daily_goal_minutes: Number(e.target.value) })}>
                    {[3, 5, 10, 15].map((m) => <option key={m} value={m}>{m} {t("ac.min")}</option>)}</select></div>
                <button type="submit" className="btn btn-primary" disabled={busy}>{t("common.save")}</button>
                {msg && <p role="status" className="text-sm text-clear">{msg}</p>}
                <ErrorNote text={err} />
              </form>
            )}
          </section>
          <nav aria-labelledby="ln" className="sheet p-2">
            <h2 id="ln" className="sr-only">{t("prof2.links")}</h2>
            <ul>
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="flex min-h-12 items-center gap-3 rounded-[var(--radius-field)] px-3 font-medium hover:bg-paper">
                    <Icon name={l.icon} className="h-5 w-5 text-brand-2" /><span className="flex-1">{t(l.key)}</span><Icon name="chevron" className="h-4 w-4 text-ink-faint" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </Page>
  );
}
