"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorNote, Loading, NeedSignIn, Page } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { Lang } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Prefs = { language: Lang; display_name: string; age_group: string; daily_goal_minutes: number };

export default function Profile() {
  const { t, user, userLoaded, setLang, refreshUser, setUser } = useApp();
  const router = useRouter();
  const { data } = useApi<Prefs>(user ? "/me/preferences" : null);
  const [p, setP] = useState<Prefs | null>(null);
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (data) setP(data); }, [data]);
  if (!userLoaded) return <Page title={t("prof.title")}><Loading /></Page>;
  if (!user) return <Page title={t("prof.title")}><NeedSignIn /></Page>;
  if (!p) return <Page title={t("prof.title")}><Loading /></Page>;
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null); setMsg(null);
    try { await fn(); setMsg(t("priv.saved")); } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  };
  return (
    <Page title={t("prof.title")} lede={user.email}>
      <form className="max-w-md space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => {
        await api("/me/preferences", { method: "PATCH", body: p }); setLang(p.language); await refreshUser(); }); }}>
        <div><label htmlFor="dn" className="lbl">{t("auth.name")}</label>
          <input id="dn" className="field" maxLength={60} value={p.display_name} onChange={(e) => setP({ ...p, display_name: e.target.value })} /></div>
        <div><label htmlFor="lng" className="lbl">{t("prof.language")}</label>
          <select id="lng" className="field" value={p.language} onChange={(e) => setP({ ...p, language: e.target.value as Lang })}>
            <option value="kk">Қазақша</option><option value="ru">Русский</option><option value="en">English</option></select></div>
        <div><label htmlFor="age" className="lbl">{t("auth.age")}</label>
          <select id="age" className="field" value={p.age_group} onChange={(e) => setP({ ...p, age_group: e.target.value })}>
            {(["teen", "adult", "senior"] as const).map((a) => <option key={a} value={a}>{t(`auth.age.${a}`)}</option>)}</select></div>
        <div><label htmlFor="goal" className="lbl">{t("prof.goal")}</label>
          <select id="goal" className="field" value={p.daily_goal_minutes} onChange={(e) => setP({ ...p, daily_goal_minutes: Number(e.target.value) })}>
            {[3, 5, 10, 15].map((m) => <option key={m} value={m}>{m} {t("ac.min")}</option>)}</select></div>
        <button type="submit" className="btn btn-primary">{t("common.save")}</button>
      </form>

      <form className="mt-12 max-w-md space-y-4 border-t border-line pt-8" onSubmit={(e) => { e.preventDefault(); run(async () => {
        await api("/auth/password", { body: { current_password: cur, new_password: nw } }); setCur(""); setNw(""); }); }}>
        <h2 className="text-lg font-bold">{t("prof.password")}</h2>
        <div><label htmlFor="cur" className="lbl">{t("prof.current")}</label><input id="cur" type="password" className="field" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></div>
        <div><label htmlFor="nw" className="lbl">{t("prof.new")}</label><input id="nw" type="password" minLength={10} className="field" value={nw} onChange={(e) => setNw(e.target.value)} autoComplete="new-password" />
          <p className="mt-1 text-sm text-ink-soft">{t("auth.password.hint")}</p></div>
        <button type="submit" className="btn btn-quiet" disabled={!cur || nw.length < 10}>{t("prof.password")}</button>
      </form>
      {msg && <p role="status" className="mt-3 text-sm text-clear">{msg}</p>}
      <ErrorNote text={err} />
      <button type="button" className="btn btn-quiet mt-10" onClick={async () => {
        await api("/auth/logout-all", { method: "POST" }).catch(() => null); setUser(null); router.push("/"); }}>{t("prof.signoutall")}</button>
    </Page>
  );
}
