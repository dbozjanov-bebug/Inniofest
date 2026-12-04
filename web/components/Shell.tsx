"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { Lang } from "@/lib/types";
import { Logo } from "./Logo";

const STAFF = new Set(["moderator", "content_editor", "analyst", "admin"]);
type Item = { href: string; key: DictKey; auth?: boolean };

const PRIMARY: Item[] = [
  { href: "/check", key: "nav.check" },
  { href: "/dashboard", key: "nav.dashboard", auth: true },
  { href: "/academy", key: "nav.academy" },
  { href: "/simulator", key: "nav.simulator" },
  { href: "/radar", key: "nav.radar" },
];
const SECONDARY: Item[] = [
  { href: "/missions", key: "nav.missions", auth: true },
  { href: "/achievements", key: "nav.achievements", auth: true },
  { href: "/leaderboard", key: "nav.leaderboard", auth: true },
  { href: "/family", key: "nav.family", auth: true },
  { href: "/history", key: "nav.history", auth: true },
  { href: "/profile", key: "nav.profile", auth: true },
  { href: "/settings/privacy", key: "nav.privacy", auth: true },
];

function LangSwitch() {
  const { lang, setLang } = useApp();
  const opts: { v: Lang; l: string }[] = [{ v: "kk", l: "Қаз" }, { v: "ru", l: "Рус" }, { v: "en", l: "Eng" }];
  return (
    <div role="group" aria-label="Language / Тіл / Язык" className="flex gap-1">
      {opts.map((o) => (
        <button key={o.v} type="button" aria-pressed={lang === o.v} onClick={() => setLang(o.v)} lang={o.v}
          className={`min-h-9 rounded-[4px] px-2.5 text-sm ${lang === o.v ? "bg-ink text-felt font-semibold" : "text-ink-soft hover:text-ink"}`}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

function NavLink({ item, onClick }: { item: Item; onClick?: () => void }) {
  const { t } = useApp();
  const path = usePathname();
  const active = path === item.href || (item.href !== "/" && path.startsWith(item.href + "/"));
  return (
    <Link href={item.href} onClick={onClick} aria-current={active ? "page" : undefined}
      className={`flex min-h-10 items-center rounded-[var(--radius-field)] px-3 text-[0.95rem] ${active ? "bg-ink text-felt font-semibold" : "text-ink-soft hover:bg-felt hover:text-ink"}`}>
      {t(item.key)}
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { t, user, setUser } = useApp();
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const visible = (i: Item) => !i.auth || !!user;

  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    router.push("/");
  }

  const nav = (close?: () => void) => (
    <>
      <nav aria-label="Main" className="flex flex-col gap-0.5">
        {PRIMARY.filter(visible).map((i) => <NavLink key={i.href} item={i} onClick={close} />)}
      </nav>
      {user && (
        <nav aria-label="Account" className="mt-6 flex flex-col gap-0.5 border-t border-line pt-4">
          {SECONDARY.map((i) => <NavLink key={i.href} item={i} onClick={close} />)}
          {STAFF.has(user.role) && <NavLink item={{ href: "/admin", key: "nav.admin" }} onClick={close} />}
        </nav>
      )}
    </>
  );

  const bottom: Item[] = [
    { href: "/check", key: "nav.check" }, { href: "/academy", key: "nav.academy" },
    { href: "/simulator", key: "nav.simulator" }, { href: "/radar", key: "nav.radar" },
  ];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 btn btn-primary">{t("common.skip")}</a>

      {/* desktop rail */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line px-4 py-6 lg:flex">
        <Link href="/" className="mb-8 flex items-center gap-2.5 px-2 text-ink" aria-label="QORGAN">
          <Logo className="h-6 w-9" />
          <span className="text-lg font-extrabold tracking-[0.04em]">QORGAN</span>
        </Link>
        <div className="flex-1 overflow-y-auto">{nav()}</div>
        <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
          <LangSwitch />
          {user ? (
            <button type="button" onClick={signOut} className="btn btn-quiet w-full">{t("nav.signout")}</button>
          ) : (
            <Link href="/login" className="btn btn-primary w-full">{t("nav.signin")}</Link>
          )}
        </div>
      </aside>

      {/* mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2 text-ink" aria-label="QORGAN">
          <Logo className="h-5 w-8" />
          <span className="font-extrabold tracking-[0.04em]">QORGAN</span>
        </Link>
        <LangSwitch />
      </header>

      <main id="main" className="pb-24 lg:pb-0">{children}</main>

      {/* mobile bottom bar */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-felt lg:hidden">
        {bottom.map((i) => {
          const active = path === i.href || path.startsWith(i.href + "/");
          return (
            <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
              className={`flex min-h-14 items-center justify-center px-1 text-center text-[0.8rem] leading-tight ${active ? "font-bold text-ink" : "text-ink-soft"}`}>
              <span className={active ? "border-b-2 border-mark pb-0.5" : ""}>{t(i.key)}</span>
            </Link>
          );
        })}
        <button type="button" onClick={() => setMenu(true)} aria-expanded={menu} aria-controls="more-menu"
          className="min-h-14 px-1 text-[0.8rem] text-ink-soft">{t("nav.more")}</button>
      </nav>
      {menu && (
        <div id="more-menu" role="dialog" aria-modal="true" aria-label={t("nav.more")} className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label={t("common.cancel")} className="absolute inset-0 bg-ink/40" onClick={() => setMenu(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[var(--radius-sheet)] bg-paper p-5">
            {nav(() => setMenu(false))}
            <div className="mt-6 border-t border-line pt-4">
              {user ? (
                <button type="button" onClick={() => { setMenu(false); signOut(); }} className="btn btn-quiet w-full">{t("nav.signout")}</button>
              ) : (
                <Link href="/login" onClick={() => setMenu(false)} className="btn btn-primary w-full">{t("nav.signin")}</Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
