"use client";

import { useApp } from "@/lib/app-context";
import { Icon } from "./Icon";

/** Shown on hosted demos (NEXT_PUBLIC_QORGAN_DEMO=1): the servers are outside Kazakhstan, so no real personal data. */
export function DemoBanner() {
  const { t } = useApp();
  if (process.env.NEXT_PUBLIC_QORGAN_DEMO !== "1") return null;
  return (
    <div role="note" className="flex items-start justify-center gap-2 bg-caution-soft px-4 py-2 text-center text-sm text-caution">
      <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{t("demo.banner")}</span>
    </div>
  );
}
