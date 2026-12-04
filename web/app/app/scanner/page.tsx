"use client";

import { ScannerPage, TextChecker } from "@/components/Check";
import { useApp } from "@/lib/app-context";

export default function CheckPage() {
  const { t } = useApp();
  return (
    <ScannerPage note={t("check.lede")}>
      <TextChecker />
    </ScannerPage>
  );
}
