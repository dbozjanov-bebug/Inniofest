"use client";

import { useState } from "react";
import { FileField, ModeTabs, ResultSlot, useRunner } from "@/components/Check";
import { ErrorNote, Page } from "@/components/ui";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app-context";

export default function ScreenshotPage() {
  const { t, lang } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const { result, setResult, err, busy, run, resultRef } = useRunner();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const f = new FormData();
    f.append("file", file);
    f.append("lang", lang);
    run(() => api("/analyze/image", { form: f }));
  };
  return (
    <Page title={t("check.title")} lede={t("check.shot.note")} wide>
      <div className="max-w-3xl">
        <ModeTabs />
        <form onSubmit={submit} className="space-y-4">
          <FileField id="shot" label={t("check.shot.label")} file={file} setFile={(f) => { setFile(f); setResult(null); }} />
          <button type="submit" className="btn btn-primary" disabled={!file || busy}>{busy ? t("check.checking") : t("check.shot.submit")}</button>
          <ErrorNote text={err} />
        </form>
      </div>
      <ResultSlot result={result} resultRef={resultRef} onReset={() => { setResult(null); setFile(null); }} />
    </Page>
  );
}
