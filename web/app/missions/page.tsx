"use client";

import { useState } from "react";
import { ErrorNote, Loading, Meter, NeedSignIn, Note, Page } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Q = { key: string; title: L10n; target: number; progress: number; complete: boolean; claimed?: boolean; xp?: number };
type Quests = { daily: Q[]; weekly: Q; seasonal: Q & { season: string } };

function Row({ q, onClaim }: { q: Q; onClaim?: () => void }) {
  const { t, pick } = useApp();
  return (
    <li className="sheet flex flex-wrap items-center gap-4 p-4">
      <div className="min-w-48 flex-1">
        <p className="font-medium">{pick(q.title)}</p>
        <div className="mt-2 max-w-xs"><Meter value={q.progress / q.target} label={pick(q.title)} /></div>
        <p className="mt-1 text-xs text-ink-soft">{q.progress}/{q.target}{q.xp ? ` · ${q.xp} XP` : ""}</p>
      </div>
      {onClaim && (q.claimed ? <span className="text-sm text-clear">✓ {t("q.claimed")}</span>
        : <button type="button" className="btn btn-primary" disabled={!q.complete} onClick={onClaim}>{t("q.claim")}</button>)}
    </li>
  );
}

export default function Missions() {
  const { t, user, userLoaded } = useApp();
  const { data, reload } = useApi<Quests>(user ? "/quests" : null);
  const [err, setErr] = useState<string | null>(null);
  const claim = async (k: string) => {
    try { await api(`/quests/${k}/claim`, { method: "POST" }); reload(); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  };
  return (
    <Page title={t("q.title")}>
      {!userLoaded ? <Loading /> : !user ? <NeedSignIn /> : !data ? <Loading /> : (
        <div className="space-y-8">
          <section><h2 className="mb-3 text-lg font-bold">{t("q.daily")}</h2>
            <ul className="space-y-3">{data.daily.map((q) => <Row key={q.key} q={q} onClaim={() => claim(q.key)} />)}</ul></section>
          <section><h2 className="mb-3 text-lg font-bold">{t("q.weekly")}</h2>
            <ul><Row q={data.weekly} onClaim={() => claim(data.weekly.key)} /></ul></section>
          <section><h2 className="mb-3 text-lg font-bold">{t("q.season")} {data.seasonal.season}</h2>
            <ul><Row q={data.seasonal} /></ul></section>
          <Note>{t("q.xpnote")}</Note>
          <ErrorNote text={err} />
        </div>
      )}
    </Page>
  );
}
