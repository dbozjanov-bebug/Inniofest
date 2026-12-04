"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { TONE } from "@/components/ResultView";
import { Empty, ErrorNote, Loading, NeedSignIn, Page, Segmented, fmtDate } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { Verdict } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Item = { id: string; excerpt: string; created_at: string; expires_at: string;
  summary: { verdict: Verdict; verdict_label: string; category_label: string | null; reasons: string[]; input_type: string; risk_index?: number } };
type H = { enabled: boolean; retention_days: number; items: Item[] };
type F = "all" | "danger" | "caution" | "other";

const TYPE_KEY: Record<string, DictKey> = {
  text: "hist2.type.text", conversation: "hist2.type.conversation", image: "hist2.type.image", url: "hist2.type.url", qr: "hist2.type.qr",
};

export default function History() {
  const { t, lang, user, userLoaded } = useApp();
  const { data, error, reload } = useApi<H>(user ? "/me/history?limit=100" : null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [f, setF] = useState<F>("all");
  const [confirm, setConfirm] = useState(false);

  const del = async (path: string) => {
    setErr(null);
    try { await api(path, { method: "DELETE" }); setConfirm(false); reload(); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
  };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.items ?? []).filter((h) => {
      const v = h.summary.verdict;
      if (f === "danger" && v !== "DANGEROUS") return false;
      if (f === "caution" && v !== "SUSPICIOUS") return false;
      if (f === "other" && (v === "DANGEROUS" || v === "SUSPICIOUS")) return false;
      if (!needle) return true;
      return [h.excerpt, h.summary.verdict_label, h.summary.category_label ?? "", ...h.summary.reasons].join(" ").toLowerCase().includes(needle);
    });
  }, [data, q, f]);

  const cta = <Link href="/app/scanner" className="btn btn-primary"><Icon name="scan" className="h-4 w-4" />{t("hist2.cta")}</Link>;

  return (
    <Page title={t("hist.title")} lede={t("hist2.sub")}>
      {!userLoaded ? <Loading /> : !user ? <NeedSignIn /> : error && !data ? (
        <div className="space-y-3"><ErrorNote text={errText(t, error)} /><button type="button" className="btn btn-quiet" onClick={reload}>{t("common.retry")}</button></div>
      ) : !data ? <Loading rows={4} /> : !data.enabled ? (
        <Empty icon="lock" title={t("hist2.off.title")} text={t("hist.off")}
          action={<Link href="/app/settings" className="btn btn-primary"><Icon name="settings" className="h-4 w-4" />{t("hist2.turnon")}</Link>} />
      ) : data.items.length === 0 ? (
        <Empty icon="history" title={t("hist2.empty.title")} text={t("hist.empty")} action={cta} />
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-4">
            <div className="w-full max-w-md">
              <label htmlFor="hq" className="lbl">{t("hist2.search")}</label>
              <input id="hq" type="search" value={q} onChange={(e) => setQ(e.target.value)} className="field py-2" />
            </div>
            <div><Segmented label={t("hist2.filter")} value={f} onChange={setF} options={[
              { value: "all", label: t("hist2.all") }, { value: "danger", label: t("hist2.f.danger") },
              { value: "caution", label: t("hist2.f.caution") }, { value: "other", label: t("hist2.f.other") },
            ]} /></div>
          </div>
          <p className="mb-3 text-sm text-ink-faint" aria-live="polite">{shown.length} / {data.items.length} {t("hist2.count")}</p>
          {shown.length === 0 ? <p className="sheet p-6 text-center text-ink-soft">{t("hist2.none")}</p> : (
            <ul className="space-y-3">
              {shown.map((h) => {
                const tone = TONE[h.summary.verdict] ?? TONE.INSUFFICIENT_INFORMATION;
                return (
                  <li key={h.id} className="sheet relative overflow-hidden p-4 pl-6 lg:p-5 lg:pl-7">
                    <span className={`absolute inset-y-0 left-0 w-1.5 ${tone.bar}`} aria-hidden="true" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`font-semibold ${tone.text}`}>{h.summary.verdict_label}
                        {h.summary.category_label && <span className="font-normal text-ink-soft"> · {h.summary.category_label}</span>}</p>
                      <span className="chip">{TYPE_KEY[h.summary.input_type] ? t(TYPE_KEY[h.summary.input_type]) : h.summary.input_type}</span>
                    </div>
                    <p className="mt-2 break-words text-ink">{h.excerpt}</p>
                    {h.summary.reasons.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {h.summary.reasons.slice(0, 3).map((r) => <li key={r} className="chip bg-paper">{r}</li>)}
                      </ul>
                    )}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-faint">
                      <span>{fmtDate(h.created_at, lang)} · {t("hist.expires")}: {fmtDate(h.expires_at, lang)}</span>
                      <button type="button" className="btn btn-ghost min-h-9 px-3 text-danger" onClick={() => del(`/me/history/${h.id}`)}>
                        <Icon name="close" className="h-4 w-4" />{t("hist.delete")}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-8 border-t border-line pt-6">
            {confirm ? (
              <div role="alertdialog" aria-labelledby="hc" className="sheet flex flex-col gap-3 border-danger/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p id="hc" className="font-medium">{t("hist2.confirm")}</p>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-danger" onClick={() => del("/me/history")}>{t("hist2.confirm.yes")}</button>
                  <button type="button" className="btn btn-quiet" onClick={() => setConfirm(false)}>{t("hist2.cancel")}</button>
                </div>
              </div>
            ) : (
              <button type="button" className="btn btn-quiet" onClick={() => setConfirm(true)}>{t("hist.clear")}</button>
            )}
          </div>
        </>
      )}
      <ErrorNote text={err} />
    </Page>
  );
}
