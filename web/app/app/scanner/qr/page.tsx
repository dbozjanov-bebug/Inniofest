"use client";

import { useEffect, useRef, useState } from "react";
import { FileField, ResultSlot, ScannerPage, useRunner } from "@/components/Check";
import { Icon } from "@/components/Icon";
import { ErrorNote, Note } from "@/components/ui";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app-context";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

export default function QrPage() {
  const { t, lang } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [supported, setSupported] = useState<boolean | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const { result, setResult, err, busy, run, resultRef } = useRunner();

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices);
    return () => stop();
  }, []);

  function stop() {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setScanning(false);
  }

  async function start() {
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setScanning(true);
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      // Decoding happens on the device; only the decoded text is sent for analysis.
      const det: Detector = new (window as unknown as { BarcodeDetector: new (o: object) => Detector }).BarcodeDetector({ formats: ["qr_code"] });
      const tick = async () => {
        if (!streamRef.current) return;
        try {
          const codes = await det.detect(v);
          if (codes[0]?.rawValue) {
            const payload = codes[0].rawValue;
            stop();
            run(() => api("/analyze/qr-payload", { body: { payload, lang } }));
            return;
          }
        } catch { /* keep scanning */ }
        requestAnimationFrame(tick);
      };
      tick();
    } catch {
      stop();
      setSupported(false);
    }
  }

  return (
    <ScannerPage note={t("check.qr.note")}>
      <div className="space-y-6 rounded-[1.125rem] border border-line bg-felt p-5 shadow-[var(--shadow-lift)] sm:p-7">
        {supported ? (
          <div className="space-y-3">
            <button type="button" className="btn btn-primary" onClick={scanning ? stop : start}>
              <Icon name={scanning ? "close" : "qr"} className="h-4 w-4" />{scanning ? t("check.qr.stop") : t("check.qr.camera")}
            </button>
            <video ref={videoRef} muted playsInline className={`${scanning ? "block" : "hidden"} w-full max-w-md rounded-[var(--radius-sheet)] bg-brand`} />
          </div>
        ) : supported === false ? <Note>{t("check.qr.nocamera")}</Note> : null}
        <form className="space-y-5" aria-busy={busy} onSubmit={(e) => {
          e.preventDefault();
          if (!file) return;
          const f = new FormData();
          f.append("file", file);
          f.append("lang", lang);
          run(() => api("/analyze/qr", { form: f }));
        }}>
          <FileField id="qrfile" label={t("check.qr.upload")} file={file} setFile={(f) => { setFile(f); setResult(null); }} />
          <button type="submit" className="btn btn-primary btn-lg" disabled={!file || busy}>{busy ? t("scan2.busy") : t("check.submit")}</button>
          <ErrorNote text={err} />
        </form>
      </div>
      <ResultSlot result={result} resultRef={resultRef} onReset={() => { setResult(null); setFile(null); }} />
    </ScannerPage>
  );
}
