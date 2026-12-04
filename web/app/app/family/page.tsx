"use client";

import { useState } from "react";
import { ErrorNote, Loading, Meter, NeedSignIn, Page, fmtDate } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import { useApi } from "@/lib/useApi";

type Member = { user_id: string; display_name: string; role: string; is_me: boolean; shares_progress: boolean;
  progress?: { lessons_this_week: number; mastered: number; streak: number } };
type Group = { id: string; name: string; weekly_goal_lessons: number; team_lessons_this_week: number; members: Member[];
  invite_code?: string; invite_expires_at?: string };

export default function Family() {
  const { t, lang, user, userLoaded } = useApp();
  const { data, reload } = useApi<Group[]>(user ? "/family" : null);
  const [name, setName] = useState("");
  const [goal, setGoal] = useState(5);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try { await fn(); reload(); } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  };
  if (!userLoaded) return <Page title={t("fam.title")}><Loading /></Page>;
  if (!user) return <Page title={t("fam.title")} lede={t("fam.lede")}><NeedSignIn /></Page>;
  return (
    <Page title={t("fam.title")} lede={t("fam.lede")}>
      {!data ? <Loading /> : (
        <div className="space-y-10">
          {data.map((g) => {
            const me = g.members.find((m) => m.is_me);
            return (
              <section key={g.id} aria-labelledby={`g-${g.id}`} className="sheet p-5 lg:p-6">
                <h2 id={`g-${g.id}`} className="text-xl font-bold">{g.name}</h2>
                <div className="mt-3 max-w-sm">
                  <Meter value={g.team_lessons_this_week / g.weekly_goal_lessons} label={t("fam.goal")} />
                  <p className="mt-1 text-sm text-ink-soft">{g.team_lessons_this_week}/{g.weekly_goal_lessons} {t("fam.team")}</p>
                </div>
                <ul className="mt-5 divide-y divide-line border-y border-line">
                  {g.members.map((m) => (
                    <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-medium">{m.display_name}{m.is_me ? ` (${t("nav.me")})` : ""}{m.role === "guardian" ? ` · ${t("fam.guardian")}` : ""}</p>
                        <p className="text-sm text-ink-soft">
                          {m.progress ? `${m.progress.lessons_this_week} ${t("fam.lessons")} · ${m.progress.mastered} ${t("fam.mastered")} · ${m.progress.streak} ${t("fam.streak")}` : t("fam.private")}
                        </p>
                      </div>
                      {me?.role === "guardian" && !m.is_me && (
                        <button type="button" className="text-sm text-danger underline" onClick={() => run(() => api(`/family/${g.id}/members/${m.user_id}`, { method: "DELETE" }))}>{t("fam.remove")}</button>
                      )}
                    </li>
                  ))}
                </ul>
                {g.invite_code && (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <p className="text-sm">{t("fam.invite")} {fmtDate(g.invite_expires_at, lang)}: <strong className="text-lg tracking-[0.15em]" translate="no">{g.invite_code}</strong></p>
                    <button type="button" className="btn btn-quiet" onClick={() => run(() => api(`/family/${g.id}/invite`, { method: "POST" }))}>{t("fam.newcode")}</button>
                  </div>
                )}
                <button type="button" className="btn btn-quiet mt-4" onClick={() => run(() => api(`/family/${g.id}/leave`, { method: "POST" }))}>{t("fam.leave")}</button>
              </section>
            );
          })}
          <div className="grid items-start gap-6 md:grid-cols-2">
            <form className="sheet space-y-3 p-5 lg:p-6" onSubmit={(e) => { e.preventDefault(); run(() => api("/family", { body: { name, weekly_goal_lessons: goal } })); }}>
              <h2 className="text-lg font-bold">{t("fam.create")}</h2>
              <div><label htmlFor="fn" className="lbl">{t("fam.name")}</label><input id="fn" className="field" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div><label htmlFor="fg" className="lbl">{t("fam.goal")}</label><input id="fg" type="number" min={1} max={30} className="field max-w-28" value={goal} onChange={(e) => setGoal(Number(e.target.value))} /></div>
              <button type="submit" className="btn btn-primary">{t("fam.create")}</button>
            </form>
            <form className="sheet space-y-3 p-5 lg:p-6" onSubmit={(e) => { e.preventDefault(); run(() => api("/family/join", { body: { code } })); }}>
              <h2 className="text-lg font-bold">{t("fam.join")}</h2>
              <div><label htmlFor="fc" className="lbl">{t("fam.code")}</label><input id="fc" className="field max-w-48 uppercase tracking-[0.15em]" required minLength={6} maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} /></div>
              <button type="submit" className="btn btn-quiet">{t("fam.join")}</button>
            </form>
          </div>
        </div>
      )}
      <ErrorNote text={err} />
    </Page>
  );
}
