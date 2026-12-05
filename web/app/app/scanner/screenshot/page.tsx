"use client";

import { useState } from "react";
import { FileField, MAX_MB, ResultSlot, ScannerPage, useRunner } from "@/components/Check";
import { ErrorNote } from "@/components/ui";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app-context";

export default function ScreenshotPage() {
  const { t, lang } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const { result, setResult, err, busy, run, resultRef } = useRunner();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) { setHint(t("scan2.nofile")); return; }
    const f = new FormData();
    f.append("file", file);
    f.append("lang", lang);
    run(() => api("/analyze/image", { form: f }));
  };
  return (
    <ScannerPage note={t("check.shot.note")}>
      <form onSubmit={submit} className="sheet space-y-5 p-5 lg:p-7" aria-busy={busy}>
        <FileField id="shot" label={t("check.shot.label").replace("{mb}", String(MAX_MB))} file={file} setFile={(f) => { setFile(f); setResult(null); setHint(null); }} />
        {hint && <p role="alert" className="text-sm font-medium text-danger">{hint}</p>}
        <div className="border-t border-line pt-5">
          <button type="submit" className="btn btn-primary btn-lg min-w-52" disabled={busy}>
            {busy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {busy ? t("scan2.busy") : t("check.shot.submit")}
          </button>
        </div>
        <ErrorNote text={err} />
      </form>
      <ResultSlot result={result} resultRef={resultRef} onReset={() => { setResult(null); setFile(null); }} />
    </ScannerPage>
  );
}
