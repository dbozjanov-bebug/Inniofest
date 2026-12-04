"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ResultView } from "@/components/ResultView";
import { Page } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { AnalysisResult } from "@/lib/types";

/** Last result of this browser tab (kept only in sessionStorage, never on the server). */
export default function ResultPage() {
  const { t } = useApp();
  const [r, setR] = useState<AnalysisResult | null | undefined>(undefined);
  useEffect(() => {
    try { setR(JSON.parse(sessionStorage.getItem("qorgan_last") || "null")); } catch { setR(null); }
  }, []);
  return (
    <Page title={t("result.title")} wide>
      {r === undefined ? null : r ? <ResultView r={r} /> : (
        <Link href="/check" className="btn btn-primary">{t("check.submit")}</Link>
      )}
    </Page>
  );
}
