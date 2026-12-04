"use client";

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { useApp } from "@/lib/app-context";

export default function ForgotPassword() {
  const { t } = useApp();
  return (
    <div className="mx-auto w-full max-w-lg px-5 py-12 lg:py-20">
      <div className="sheet p-6 lg:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-brand"><Icon name="lock" /></span>
        <h1 className="mt-4 text-[1.75rem] font-bold text-brand">{t("fp.title")}</h1>
        <p className="mt-3 text-ink-soft">{t("fp.d")}</p>
        <p className="mt-4 flex gap-2 rounded-[var(--radius-field)] bg-caution-soft p-3 text-sm text-caution">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />{t("fp.warn")}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/login" className="btn btn-primary">{t("nav.signin")}</Link>
          <Link href="/register" className="btn btn-quiet">{t("fp.new")}</Link>
        </div>
      </div>
    </div>
  );
}
