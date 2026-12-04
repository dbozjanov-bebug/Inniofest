"use client";

import { ModeTabs, TextChecker } from "@/components/Check";
import { Page } from "@/components/ui";
import { useApp } from "@/lib/app-context";

export default function CheckPage() {
  const { t } = useApp();
  return (
    <Page title={t("check.title")} lede={t("check.lede")} wide>
      <div className="max-w-3xl"><ModeTabs /></div>
      <div className="max-w-6xl"><TextChecker /></div>
    </Page>
  );
}
