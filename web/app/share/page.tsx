"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Scanner, ScannerPage } from "@/components/Check";

/** PWA Web Share Target: text/links shared from other apps arrive here as GET params. */
function Inner() {
  const p = useSearchParams();
  const shared = [p.get("title"), p.get("text"), p.get("url")].filter(Boolean).join("\n").slice(0, 8000);
  return (
    <ScannerPage>
      <Scanner initialMode="text" initialText={shared} />
    </ScannerPage>
  );
}

export default function SharePage() {
  return <Suspense><Inner /></Suspense>;
}
