"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorNote, Loading, NeedSignIn, Note, Page, fmtDate } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import { useApi } from "@/lib/useApi";

type H = { enabled: boolean; retention_days: number; items: { id: string; excerpt: string; created_at: string; expires_at: string;
  summary: { verdict: string; verdict_label: string; category_label: string | null; reasons: string[]; input_type: string } }[] };
const TONE: Record<string, string> = { DANGEROUS: "bg-danger", SUSPICIOUS: "bg-caution", INSUFFICIENT_INFORMATION: "bg-unknown", NO_OBVIOUS_THREAT_INDICATORS: "bg-clear" };

export default function History() {
  const { t, lang, user, userLoaded } = useApp();
  const { data, reload } = useApi<H>(user ? "/me/history" : null);
  const [err, setErr] = useState<string | null>(null);
  const del = async (path: string) => {
    try { await api(path, { method: "DELETE" }); reload(); } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  };
  return (
    <Page title={t("hist.title")}>
      {!userLoaded ? <Loading /> : !user ? <NeedSignIn /> : !data ? <Loading /> : !data.enabled ? (
        <Note>{t("hist.off")} <Link href="/settings/privacy" className="underline">{t("nav.privacy")}</Link></Note>
      ) : data.items.length === 0 ? <Note>{t("hist.empty")}</Note> : (
        <>
          <ul className="space-y-3">
            {data.items.map((h) => (
              <li key={h.id} className="sheet relative overflow-hidden p-4 pl-6">
                <span className={`absolute inset-y-0 left-0 w-1.5 ${TONE[h.summary.verdict]}`} aria-hidden="true" />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">{h.summary.verdict_label}{h.summary.category_label ? ` — ${h.summary.category_label}` : ""}</p>
                  <p className="text-xs text-ink-faint">{fmtDate(h.created_at, lang)}</p>
                </div>
                <p className="mt-1 font-serif text-ink-soft">{h.excerpt}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-faint">
                  <span>{t("hist.expires")}: {fmtDate(h.expires_at, lang)}</span>
                  <button type="button" className="text-sm text-danger underline" onClick={() => del(`/me/history/${h.id}`)}>{t("hist.delete")}</button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-quiet mt-6" onClick={() => del("/me/history")}>{t("hist.clear")}</button>
        </>
      )}
      <ErrorNote text={err} />
    </Page>
  );
}
