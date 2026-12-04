"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { ErrorNote, Loading, NeedSignIn, Note, Page, Toggle } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { Lang } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Prefs = { language: Lang; history_enabled: boolean; history_retention_days: number; leaderboard_opt_in: boolean; leaderboard_alias: string | null;
  share_progress_with_family: boolean; notifications_learning: boolean; notifications_threats: boolean };

function Section({ id, icon, title, children, tone }: { id: string; icon: IconName; title: string; children: React.ReactNode; tone?: "danger" }) {
  return (
    <section aria-labelledby={id} className={`sheet p-5 lg:p-6 ${tone === "danger" ? "border-danger/40" : ""}`}>
      <h2 id={id} className={`mb-4 flex items-center gap-2 text-xl font-bold ${tone === "danger" ? "text-danger" : ""}`}>
        <Icon name={icon} className={`h-5 w-5 ${tone === "danger" ? "" : "text-brand-2"}`} />{title}
      </h2>
      {children}
    </section>
  );
}

const LANGS: [Lang, string][] = [["kk", "Қазақша"], ["ru", "Русский"], ["en", "English"]];

export default function Settings() {
  const { t, user, userLoaded, setUser, setLang } = useApp();
  const router = useRouter();
  const { data } = useApi<Prefs>(user ? "/me/preferences" : null);
  const [p, setP] = useState<Prefs | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [delErr, setDelErr] = useState<string | null>(null);
  useEffect(() => { if (data) setP(data); }, [data]);
  if (!userLoaded) return <Page title={t("set2.title")}><Loading /></Page>;
  if (!user) return <Page title={t("set2.title")}><NeedSignIn /></Page>;
  if (!p) return <Page title={t("set2.title")} lede={t("set2.sub")}><Loading rows={5} /></Page>;
  const set = (k: keyof Prefs, v: unknown) => setP({ ...p, [k]: v });
  const code = (e: unknown) => (e instanceof ApiError ? e.code : "generic");

  async function save() {
    setErr(null); setMsg(null);
    try {
      const body: Record<string, unknown> = { ...p };
      if (!p!.leaderboard_alias) delete body.leaderboard_alias;
      const next = await api<Prefs>("/me/preferences", { method: "PATCH", body });
      setP(next); setLang(next.language);
      setMsg(t("priv.saved"));
    } catch (e) {
      const c = code(e);
      setErr(c === "alias_required_for_leaderboard" ? t("priv.alias") + " ✱" : errText(t, c));
    }
  }
  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr(null); setPwMsg(null);
    try { await api("/auth/password", { body: { current_password: cur, new_password: nw } }); setCur(""); setNw(""); setPwMsg(t("set2.pw.ok")); }
    catch (e) { setPwErr(errText(t, code(e))); }
  }
  async function exportData() {
    setErr(null);
    try {
      const d = await api("/me/export");
      const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = "qorgan-my-data.json"; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setErr(errText(t, code(e))); }
  }
  async function deleteAccount() {
    setDelErr(null);
    try { await api("/me/delete", { body: { password: pw, confirm } }); setUser(null); router.push("/"); }
    catch (e) { setDelErr(errText(t, code(e))); }
  }

  const saveBar = (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="btn btn-primary" onClick={save}>{t("priv.save")}</button>
      {msg && <p role="status" className="text-sm text-clear">{msg}</p>}
      <ErrorNote text={err} />
    </div>
  );

  return (
    <Page title={t("set2.title")} lede={t("set2.sub")}>
      <div className="space-y-6">
        <Section id="s-lang" icon="globe" title={t("set2.lang")}>
          <fieldset>
            <legend className="sr-only">{t("set2.lang")}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {LANGS.map(([v, l]) => (
                <label key={v} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-field)] border px-4 ${p.language === v ? "border-brand bg-accent-soft font-semibold" : "border-line-strong/50"}`}>
                  <input type="radio" name="lang" value={v} checked={p.language === v} onChange={() => set("language", v)} className="h-4 w-4 accent-[var(--color-brand)]" />{l}
                </label>
              ))}
            </div>
          </fieldset>
        </Section>

        <Section id="s-priv" icon="lock" title={t("priv.title")}>
          <Note>{t("priv.stored.d")}</Note>
          <div className="mt-4 divide-y divide-line border-y border-line">
            <Toggle id="hist" checked={p.history_enabled} onChange={(v) => set("history_enabled", v)} label={t("priv.history")} hint={t("priv.history.d")} />
            {p.history_enabled && (
              <div className="py-3">
                <label htmlFor="ret" className="lbl">{t("priv.retention")}</label>
                <select id="ret" className="field w-auto" value={p.history_retention_days} onChange={(e) => set("history_retention_days", Number(e.target.value))}>
                  {[1, 7, 30, 90].map((d) => <option key={d} value={d}>{d} {t("priv.days")}</option>)}
                </select>
              </div>
            )}
            <Toggle id="lb" checked={p.leaderboard_opt_in} onChange={(v) => set("leaderboard_opt_in", v)} label={t("priv.leaderboard")} />
            {p.leaderboard_opt_in && (
              <div className="py-3">
                <label htmlFor="alias" className="lbl">{t("priv.alias")}</label>
                <input id="alias" className="field max-w-xs" minLength={3} maxLength={24} value={p.leaderboard_alias ?? ""} onChange={(e) => set("leaderboard_alias", e.target.value)} />
              </div>
            )}
            <Toggle id="fam" checked={p.share_progress_with_family} onChange={(v) => set("share_progress_with_family", v)} label={t("priv.family")} hint={t("priv.family.d")} />
          </div>
        </Section>

        <Section id="s-notif" icon="bell" title={t("set2.notif")}>
          <div className="divide-y divide-line border-y border-line">
            <Toggle id="nl" checked={p.notifications_learning} onChange={(v) => set("notifications_learning", v)} label={t("priv.notif.learning")} />
            <Toggle id="nt" checked={p.notifications_threats} onChange={(v) => set("notifications_threats", v)} label={t("priv.notif.threats")} />
          </div>
        </Section>

        <div className="sticky bottom-20 z-10 rounded-[var(--radius-sheet)] bg-paper/95 py-2 backdrop-blur lg:bottom-4">{saveBar}</div>

        <Section id="s-sec" icon="shield" title={t("set2.security")}>
          <form className="max-w-md space-y-4" onSubmit={changePassword}>
            <h3 className="font-semibold">{t("prof.password")}</h3>
            <div><label htmlFor="cur" className="lbl">{t("prof.current")}</label>
              <input id="cur" type="password" className="field" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></div>
            <div><label htmlFor="nw" className="lbl">{t("prof.new")}</label>
              <input id="nw" type="password" minLength={10} className="field" value={nw} onChange={(e) => setNw(e.target.value)} autoComplete="new-password" aria-describedby="nw-h" />
              <p id="nw-h" className="mt-1 text-sm text-ink-soft">{t("auth.password.hint")}</p></div>
            <button type="submit" className="btn btn-quiet" disabled={!cur || nw.length < 10}>{t("prof.password")}</button>
            {pwMsg && <p role="status" className="text-sm text-clear">{pwMsg}</p>}
            <ErrorNote text={pwErr} />
          </form>
          <div className="mt-6 border-t border-line pt-5">
            <button type="button" className="btn btn-quiet" onClick={async () => {
              await api("/auth/logout-all", { method: "POST" }).catch(() => null); setUser(null); router.push("/"); }}>
              <Icon name="logout" className="h-4 w-4" />{t("prof.signoutall")}
            </button>
          </div>
        </Section>

        <Section id="s-data" icon="upload" title={t("set2.data")}>
          <p className="text-sm text-ink-soft">{t("priv.export.d")}</p>
          <button type="button" className="btn btn-quiet mt-3" onClick={exportData}>{t("priv.export")}</button>
        </Section>

        <Section id="s-del" icon="alert" title={t("set2.danger")} tone="danger">
          <h3 className="font-semibold">{t("priv.delete")}</h3>
          <p className="mt-1 text-sm prose-measure">{t("priv.delete.d")}</p>
          <p className="mt-3 text-sm font-medium">{t("priv.delete.confirm")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input aria-label="DELETE" className="field max-w-40" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" />
            <input aria-label={t("auth.password")} type="password" className="field max-w-60" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
            <button type="button" className="btn btn-danger" disabled={confirm !== "DELETE" || !pw} onClick={deleteAccount}>{t("priv.delete")}</button>
          </div>
          <ErrorNote text={delErr} />
        </Section>
      </div>
    </Page>
  );
}
