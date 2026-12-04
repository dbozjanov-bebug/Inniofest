"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Empty, ErrorNote, Loading, Meter, Note, Page, Segmented, Stat, fmtDate } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Q = { key: string; title: L10n; target: number; progress: number; complete: boolean; claimed?: boolean; xp?: number };
type Quests = { daily: Q[]; weekly: Q; seasonal: Q & { season: string } };
type P = { level: { level: number; xp: number; progress: number; next_level_at: number };
  streak: { current: number; longest: number; freezes: number; max_freezes: number };
  badges: { id: string; awarded_at: string }[]; badge_catalog: Record<string, L10n> };
type LB = { period: string; entries: { rank: number; alias: string; xp: number; is_me: boolean }[]; me: { rank: number; xp: number } | null; opted_in: boolean };
type Sim = { scenarios: { key: string; passed: boolean }[] };

function Mission({ q, onClaim }: { q: Q; onClaim?: () => void }) {
  const { t, pick } = useApp();
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${q.complete ? "bg-clear-soft text-clear" : "bg-accent-soft text-brand"}`}>
        <Icon name={q.complete ? "check" : "target"} className="h-5 w-5" />
      </span>
      <div className="min-w-44 flex-1">
        <p className="font-medium">{pick(q.title)}</p>
        <div className="mt-2 max-w-sm"><Meter value={q.progress / q.target} label={pick(q.title)} /></div>
        <p className="num mt-1 text-xs text-ink-faint">{q.progress}/{q.target}{q.xp ? ` · +${q.xp} XP` : ""}</p>
      </div>
      {onClaim && (q.claimed ? <span className="chip bg-clear-soft text-clear"><Icon name="check" className="h-3.5 w-3.5" />{t("q.claimed")}</span>
        : <button type="button" className="btn btn-primary" disabled={!q.complete} onClick={onClaim}>{t("q.claim")}</button>)}
    </li>
  );
}

function BadgeMark({ earned }: { earned: boolean }) {
  return (
    <svg viewBox="0 0 40 40" className="h-11 w-11 shrink-0" aria-hidden="true">
      <path d="M20 3 35 11v18L20 37 5 29V11Z" fill={earned ? "var(--color-mark)" : "var(--color-paper)"}
        stroke={earned ? "var(--color-brand)" : "var(--color-line-strong)"} strokeWidth="2" strokeDasharray={earned ? undefined : "3 3"} />
      {earned && <path d="m13 20 5 5 9-10" fill="none" stroke="var(--color-brand)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

function Leaderboard() {
  const { t } = useApp();
  const [scope, setScope] = useState<"weekly" | "season">("weekly");
  const { data, error, reload } = useApi<LB>(`/leaderboard?scope=${scope}`);
  return (
    <section aria-labelledby="lb-h" className="sheet p-5 lg:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="lb-h" className="text-xl font-bold">{t("lb.title")}</h2>
        <Segmented label={t("lb.title")} value={scope} onChange={setScope}
          options={[{ value: "weekly", label: t("lb.weekly") }, { value: "season", label: t("lb.season") }]} />
      </div>
      {error && !data ? (
        <div className="space-y-2"><ErrorNote text={errText(t, error)} /><button type="button" className="btn btn-quiet" onClick={reload}>{t("common.retry")}</button></div>
      ) : !data ? <Loading rows={3} /> : (
        <div className="space-y-4">
          {!data.opted_in && <Note tone="mark">{t("lb.optin")} <Link href="/app/settings" className="underline">{t("nav.settings")}</Link></Note>}
          {data.entries.length === 0 ? <p className="text-ink-soft">{t("lb.empty")}</p> : (
            <table className="w-full">
              <caption className="sr-only">{t("lb.title")} {data.period}</caption>
              <thead><tr className="border-b border-line text-left text-sm text-ink-soft">
                <th className="py-2 pr-4 font-medium">#</th><th className="py-2 font-medium">{t("priv.alias")}</th><th className="py-2 text-right font-medium">XP</th>
              </tr></thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.rank} className={`border-b border-line last:border-0 ${e.is_me ? "bg-mark-soft font-semibold" : ""}`}>
                    <td className="num py-2.5 pr-4">{e.rank}</td><td className="py-2.5">{e.alias}</td><td className="num py-2.5 text-right">{e.xp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

export default function Challenges() {
  const { t, pick, lang, user, userLoaded } = useApp();
  const quests = useApi<Quests>(user ? "/quests" : null);
  const prog = useApi<P>(user ? "/progress" : null);
  const sim = useApi<Sim>(user ? "/simulator" : null);
  const comps = useApi<{ id: string; name: L10n }[]>("/academy/competencies");
  const [err, setErr] = useState<string | null>(null);
  const claim = async (k: string) => {
    setErr(null);
    try { await api(`/quests/${k}/claim`, { method: "POST" }); quests.reload(); prog.reload(); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  };

  const passed = sim.data?.scenarios.filter((s) => s.passed).length ?? 0;
  const simCard = (
    <section aria-labelledby="sim-h" className="rounded-[var(--radius-sheet)] bg-brand p-6 text-white">
      <h2 id="sim-h" className="flex items-center gap-2 text-xl font-bold"><Icon name="play" className="h-5 w-5 text-mint" />{t("chal.sim.title")}</h2>
      <p className="mt-2 max-w-md text-mint">{t("chal.sim.text")}</p>
      {sim.data && <p className="num mt-3 text-sm text-white/85">{passed} / {sim.data.scenarios.length} {t("chal.sim.done")}</p>}
      <Link href="/app/simulator" className="btn mt-5 bg-mint text-brand hover:bg-white">{t("chal.sim.cta")}</Link>
    </section>
  );

  if (!userLoaded) return <Page title={t("chal.title")} lede={t("chal.sub")} wide><Loading rows={4} /></Page>;
  if (!user) return (
    <Page title={t("chal.title")} lede={t("chal.sub")} wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <Empty icon="trophy" title={t("chal.title")} text={t("chal.guest")}
          action={<div className="flex flex-wrap justify-center gap-2">
            <Link href="/login?next=/app/challenges" className="btn btn-primary">{t("nav.signin")}</Link>
            <Link href="/register" className="btn btn-quiet">{t("nav.register")}</Link></div>} />
        {simCard}
      </div>
    </Page>
  );

  const p = prog.data;
  const earned = new Map((p?.badges ?? []).map((b) => [b.id, b.awarded_at]));
  const ids = p ? Object.keys(p.badge_catalog).sort((a, b) => Number(earned.has(b)) - Number(earned.has(a))) : [];
  const failed = (quests.error && !quests.data) || (prog.error && !prog.data);

  return (
    <Page title={t("chal.title")} lede={t("chal.sub")} wide>
      {failed && (
        <div className="mb-6 space-y-2"><ErrorNote text={errText(t, quests.error ?? prog.error ?? "generic")} />
          <button type="button" className="btn btn-quiet" onClick={() => { quests.reload(); prog.reload(); }}>{t("common.retry")}</button></div>
      )}
      {p ? (
        <div className="mb-8 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat icon="star" label={t("dash.level")} value={p.level.level} sub={`${p.level.xp} / ${p.level.next_level_at} XP`}>
            <Meter value={p.level.progress} label={t("dash.level")} />
          </Stat>
          <Stat icon="flame" label={t("dash.streak")} value={p.streak.current} sub={`${t("ach.longest")}: ${p.streak.longest}`} />
          <Stat icon="shield" label={t("ach.freezes")} value={`${p.streak.freezes}/${p.streak.max_freezes}`} sub={t("ach.freezes.d")} />
          <Stat icon="trophy" label={t("chal.badges")} value={`${earned.size}/${ids.length}`} sub={t("chal.earned")} />
        </div>
      ) : !prog.error && <div className="mb-8"><Loading rows={2} /></div>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {quests.data ? (
            <>
              <section aria-labelledby="qd" className="sheet overflow-hidden">
                <h2 id="qd" className="border-b border-line px-5 py-4 text-xl font-bold">{t("q.daily")}</h2>
                <ul className="divide-y divide-line">{quests.data.daily.map((q) => <Mission key={q.key} q={q} onClaim={() => claim(q.key)} />)}</ul>
              </section>
              <section aria-labelledby="qw" className="sheet overflow-hidden">
                <h2 id="qw" className="border-b border-line px-5 py-4 text-xl font-bold">{t("q.weekly")}</h2>
                <ul><Mission q={quests.data.weekly} onClaim={() => claim(quests.data!.weekly.key)} /></ul>
                <h2 className="border-y border-line px-5 py-4 text-xl font-bold">{t("q.season")} {quests.data.seasonal.season}</h2>
                <ul><Mission q={quests.data.seasonal} /></ul>
              </section>
              <ErrorNote text={err} />
              <p className="text-sm text-ink-faint">{t("q.xpnote")}</p>
            </>
          ) : !quests.error && <Loading rows={3} />}

          {p && (
            <section aria-labelledby="bd">
              <h2 id="bd" className="mb-3 text-xl font-bold">{t("ach.title")}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {ids.map((id) => {
                  const at = earned.get(id);
                  const comp = id.startsWith("mastery_") ? comps.data?.find((c) => c.id === id.slice(8)) : undefined;
                  return (
                    <li key={id} className={`flex items-center gap-3 rounded-[var(--radius-sheet)] border p-4 ${at ? "border-brand-2/40 bg-felt" : "border-line bg-paper text-ink-soft"}`}>
                      <BadgeMark earned={!!at} />
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{pick(p.badge_catalog[id])}{comp ? `: ${pick(comp.name)}` : ""}</p>
                        <p className="text-xs">{at ? fmtDate(at, lang) : t("ach.locked")}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
        <div className="space-y-6">
          {simCard}
          <Leaderboard />
        </div>
      </div>
    </Page>
  );
}
