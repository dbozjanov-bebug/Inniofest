"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ModeTabs, TextChecker } from "@/components/Check";
import { Page } from "@/components/ui";
import { useApp } from "@/lib/app-context";

/** PWA Web Share Target: text/links shared from other apps arrive here as GET params. */
function Inner() {
  const { t } = useApp();
  const p = useSearchParams();
  const shared = [p.get("title"), p.get("text"), p.get("url")].filter(Boolean).join("\n").slice(0, 8000);
  return (
    <Page title={t("check.title")} lede={t("check.lede")} wide>
      <div className="max-w-3xl"><ModeTabs /></div>
      <TextChecker initialText={shared} />
    </Page>
  );
}

export default function SharePage() {
  return <Suspense><Inner /></Suspense>;
}
