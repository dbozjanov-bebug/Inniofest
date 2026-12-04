"use client";

import { useState } from "react";
import { ModeTabs, ResultSlot, useRunner } from "@/components/Check";
import { ErrorNote, Page, Toggle } from "@/components/ui";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app-context";

export default function LinkPage() {
  const { t, lang } = useApp();
  const [url, setUrl] = useState("");
  const [live, setLive] = useState(true);
  const { result, setResult, err, busy, run, resultRef } = useRunner();
  return (
    <Page title={t("check.title")} wide>
      <div className="max-w-3xl">
        <ModeTabs />
        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) run(() => api("/analyze/url", { body: { url, lang, live_url_inspection: live } }));
        }}>
          <div>
            <label htmlFor="url" className="lbl">{t("check.link.label")}</label>
            <input id="url" type="text" inputMode="url" autoComplete="off" spellCheck={false} value={url}
              onChange={(e) => setUrl(e.target.value)} maxLength={2048} className="field font-serif" placeholder="example.kz/…" />
          </div>
          <Toggle id="live" checked={live} onChange={setLive} label={t("check.link.live")} />
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t("check.checking") : t("check.link.submit")}</button>
          <ErrorNote text={err} />
        </form>
      </div>
      <ResultSlot result={result} resultRef={resultRef} onReset={() => { setResult(null); setUrl(""); }} />
    </Page>
  );
}
