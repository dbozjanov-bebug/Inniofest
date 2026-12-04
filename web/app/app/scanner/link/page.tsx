"use client";

import { useState } from "react";
import { ResultSlot, ScannerPage, useRunner } from "@/components/Check";
import { Icon } from "@/components/Icon";
import { ErrorNote, Toggle } from "@/components/ui";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app-context";

/** Loose client check: something with a dot and no spaces. The server does the real parsing. */
function looksLikeUrl(v: string) {
  const s = v.trim();
  return s.length > 3 && !/\s/.test(s) && /[^.]\.[^.]/.test(s);
}

export default function LinkPage() {
  const { t, lang } = useApp();
  const [url, setUrl] = useState("");
  const [live, setLive] = useState(true);
  const [hint, setHint] = useState<string | null>(null);
  const { result, setResult, err, busy, run, resultRef } = useRunner();
  return (
    <ScannerPage>
      <form className="sheet space-y-5 p-5 lg:p-7" aria-busy={busy} onSubmit={(e) => {
        e.preventDefault();
        if (!looksLikeUrl(url)) { setHint(t("scan2.url.bad")); document.getElementById("url")?.focus(); return; }
        run(() => api("/analyze/url", { body: { url: url.trim(), lang, live_url_inspection: live } }));
      }}>
        <div>
          <label htmlFor="url" className="lbl">{t("check.link.label")}</label>
          <input id="url" type="text" inputMode="url" autoComplete="off" spellCheck={false} value={url}
            onChange={(e) => { setUrl(e.target.value); setHint(null); }} maxLength={2048} aria-invalid={!!hint}
            className="field font-mono text-[0.95rem]" placeholder="example.kz/…" />
        </div>
        <p className="flex items-start gap-2 rounded-[var(--radius-field)] bg-caution-soft p-3 text-sm text-caution">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />{t("scan2.url.warn")}
        </p>
        <Toggle id="live" checked={live} onChange={setLive} label={t("check.link.live")} />
        {hint && <p role="alert" className="text-sm font-medium text-danger">{hint}</p>}
        <div className="border-t border-line pt-5">
          <button type="submit" className="btn btn-primary btn-lg min-w-52" disabled={busy}>
            {busy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {busy ? t("scan2.busy") : t("check.link.submit")}
          </button>
        </div>
        <ErrorNote text={err} />
      </form>
      <ResultSlot result={result} resultRef={resultRef} onReset={() => { setResult(null); setUrl(""); }} />
    </ScannerPage>
  );
}
