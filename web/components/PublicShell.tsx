"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/lib/app-context";
import { DemoBanner } from "./DemoBanner";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { LangSwitch } from "./Shell";

export function PublicShell({ children }: { children: React.ReactNode }) {
  const { t, user } = useApp();
  const [open, setOpen] = useState(false);
  const links: [string, string][] = [
    ["/#how", t("land.nav.how")], ["/#features", t("land.nav.features")],
    ["/app/academy", t("nav.academy")], ["/app/radar", t("nav.radar")], ["/#faq", t("land.nav.faq")],
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50">{t("common.skip")}</a>
      <DemoBanner />
      <header className="sticky top-0 z-30 border-b border-line bg-felt/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 text-brand" aria-label="QORGAN">
            <Logo className="h-6 w-9" />
            <span className="font-display text-lg font-extrabold tracking-[0.06em]">QORGAN</span>
          </Link>
          <nav aria-label={t("nav.menu")} className="hidden items-center gap-0.5 xl:flex">
            {links.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap rounded-[8px] px-3 py-2 text-sm font-medium text-ink-soft hover:bg-paper hover:text-ink">{l}</Link>)}
          </nav>
          <div className="flex items-center gap-2">
            <div className="hidden md:block"><LangSwitch /></div>
            {user
              ? <Link href="/app" className="btn btn-primary">{t("nav.overview")}</Link>
              : <>
                  <Link href="/login" className="btn btn-ghost hidden sm:inline-flex">{t("nav.signin")}</Link>
                  <Link href="/app/scanner" className="btn btn-primary">{t("land.cta")}</Link>
                </>}
            <button type="button" className="btn btn-ghost btn-icon xl:hidden" aria-expanded={open} aria-controls="pub-menu"
              aria-label={t("nav.menu")} onClick={() => setOpen(!open)}><Icon name={open ? "close" : "menu"} /></button>
          </div>
        </div>
        {open && (
          <div id="pub-menu" className="border-t border-line bg-felt px-5 py-3 xl:hidden">
            <nav aria-label={t("nav.menu")} className="flex flex-col">
              {links.map(([h, l]) => <Link key={h} href={h} onClick={() => setOpen(false)} className="min-h-11 py-2.5 font-medium">{l}</Link>)}
              {!user && <Link href="/login" onClick={() => setOpen(false)} className="min-h-11 py-2.5 font-medium">{t("nav.signin")}</Link>}
            </nav>
            <div className="mt-2 md:hidden"><LangSwitch /></div>
          </div>
        )}
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="bg-brand text-mint">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
          <div>
            <p className="flex items-center gap-2.5 text-white"><Logo className="h-6 w-9" /><span className="font-display text-lg font-extrabold tracking-[0.06em]">QORGAN</span></p>
            <p className="mt-3 max-w-sm text-sm">{t("land.footer.about")}</p>
            <div className="mt-5"><LangSwitch dark /></div>
          </div>
          <nav aria-label={t("land.footer.product")}>
            <p className="font-semibold text-white">{t("land.footer.product")}</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="hover:text-white hover:underline" href="/app/scanner">{t("nav.scanner")}</Link></li>
              <li><Link className="hover:text-white hover:underline" href="/app/academy">{t("nav.academy")}</Link></li>
              <li><Link className="hover:text-white hover:underline" href="/app/simulator">{t("nav.simulator")}</Link></li>
              <li><Link className="hover:text-white hover:underline" href="/app/radar">{t("nav.radar")}</Link></li>
            </ul>
          </nav>
          <nav aria-label={t("land.footer.info")}>
            <p className="font-semibold text-white">{t("land.footer.info")}</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link className="hover:text-white hover:underline" href="/privacy-notice">{t("land.footer.privacy")}</Link></li>
              <li><Link className="hover:text-white hover:underline" href="/#faq">{t("land.nav.faq")}</Link></li>
            </ul>
          </nav>
        </div>
        <p className="mx-auto max-w-7xl border-t border-white/15 px-5 py-5 text-xs lg:px-8">{t("land.footer.note")}</p>
      </footer>
    </div>
  );
}
