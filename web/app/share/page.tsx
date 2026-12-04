"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ScannerPage, TextChecker } from "@/components/Check";
import { useApp } from "@/lib/app-context";

/** PWA Web Share Target: text/links shared from other apps arrive here as GET params. */
function Inner() {
  const { t } = useApp();
  const p = useSearchParams();
  const shared = [p.get("title"), p.get("text"), p.get("url")].filter(Boolean).join("\n").slice(0, 8000);
  return (
    <ScannerPage note={t("check.lede")}>
      <TextChecker initialText={shared} />
    </ScannerPage>
  );
}

export default function SharePage() {
  return <Suspense><Inner /></Suspense>;
}
