"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/Icon";
import { IncidentHelp } from "@/components/IncidentHelp";
import { useApp } from "@/lib/app-context";

function Inner() {
  const s = useSearchParams().get("s");
  return <IncidentHelp headingLevel={2} initial={s} />;
}

export default function HelpPage() {
  const { t } = useApp();
  return (
    <div className="enter mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:py-12">
      <header>
        <h1 className="text-[2rem] font-bold leading-[1.1] sm:text-[2.5rem]">{t("inc.page.title")}</h1>
        <p className="mt-3 text-lg text-ink-soft">{t("inc.page.sub")}</p>
      </header>
      <div className="mt-8 rounded-[1.125rem] border border-line bg-felt p-5 shadow-[var(--shadow-lift)] sm:p-7">
        <Suspense><Inner /></Suspense>
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/app/scanner" className="btn btn-primary"><Icon name="scan" className="h-4 w-4" />{t("q.submit")}</Link>
        <Link href="/#faq" className="btn btn-quiet">{t("inc.page.faq")}</Link>
      </div>
    </div>
  );
}
