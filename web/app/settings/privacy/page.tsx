"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorNote, Loading, NeedSignIn, Note, Page, Toggle } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import { useApi } from "@/lib/useApi";

type Prefs = { history_enabled: boolean; history_retention_days: number; leaderboard_opt_in: boolean; leaderboard_alias: string | null;
  share_progress_with_family: boolean; notifications_learning: boolean; notifications_threats: boolean };

export default function Privacy() {
  const { t, user, userLoaded, setUser } = useApp();
  const router = useRouter();
  const { data } = useApi<Prefs>(user ? "/me/preferences" : null);
  const [p, setP] = useState<Prefs | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  useEffect(() => { if (data) setP(data); }, [data]);
  if (!userLoaded) return <Page title={t("priv.title")}><Loading /></Page>;
  if (!user) return <Page title={t("priv.title")}><NeedSignIn /></Page>;
  if (!p) return <Page title={t("priv.title")}><Loading /></Page>;
  const set = (k: keyof Prefs, v: unknown) => setP({ ...p, [k]: v });

  async function save() {
    setErr(null); setMsg(null);
    try {
      const body: Record<string, unknown> = { ...p };
      if (!p!.leaderboard_alias) delete body.leaderboard_alias;
      setP(await api<Prefs>("/me/preferences", { method: "PATCH", body }));
      setMsg(t("priv.saved"));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "generic";
      setErr(code === "alias_required_for_leaderboard" ? t("priv.alias") + " ✱" : errText(t, code));
    }
  }
  async function exportData() {
    const d = await api("/me/export");
    const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "qorgan-my-data.json"; a.click();
    URL.revokeObjectURL(url);
  }
  async function deleteAccount() {
    setErr(null);
    try {
      await api("/me/delete", { body: { password: pw, confirm } });
      setUser(null);
      router.push("/");
    } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  }

  return (
    <Page title={t("priv.title")}>
      <section className="mb-8"><h2 className="mb-2 text-lg font-bold">{t("priv.stored")}</h2><Note>{t("priv.stored.d")}</Note></section>
      <section className="divide-y divide-line border-y border-line">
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
        <Toggle id="nl" checked={p.notifications_learning} onChange={(v) => set("notifications_learning", v)} label={t("priv.notif.learning")} />
        <Toggle id="nt" checked={p.notifications_threats} onChange={(v) => set("notifications_threats", v)} label={t("priv.notif.threats")} />
      </section>
      <button type="button" className="btn btn-primary mt-6" onClick={save}>{t("priv.save")}</button>
      {msg && <p role="status" className="mt-3 text-sm text-clear">{msg}</p>}
      <ErrorNote text={err} />

      <section className="mt-12 border-t border-line pt-8">
        <h2 className="text-lg font-bold">{t("priv.export")}</h2>
        <p className="mt-1 text-sm text-ink-soft">{t("priv.export.d")}</p>
        <button type="button" className="btn btn-quiet mt-3" onClick={exportData}>{t("priv.export")}</button>
      </section>
      <section className="mt-10 rounded-[var(--radius-sheet)] border border-danger/40 p-5">
        <h2 className="text-lg font-bold text-danger">{t("priv.delete")}</h2>
        <p className="mt-1 text-sm prose-measure">{t("priv.delete.d")}</p>
        <p className="mt-3 text-sm font-medium">{t("priv.delete.confirm")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input aria-label="DELETE" className="field max-w-40" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" />
          <input aria-label={t("auth.password")} type="password" className="field max-w-60" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
          <button type="button" className="btn btn-danger" disabled={confirm !== "DELETE" || !pw} onClick={deleteAccount}>{t("priv.delete")}</button>
        </div>
      </section>
    </Page>
  );
}
