"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { Lang } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { DemoBanner } from "./DemoBanner";
import { Icon, type IconName } from "./Icon";
import { Logo } from "./Logo";
import { PublicShell } from "./PublicShell";

const STAFF = new Set(["moderator", "content_editor", "analyst", "admin"]);
const PUBLIC = ["/", "/login", "/register", "/forgot-password", "/onboarding", "/privacy-notice"];

type Item = { href: string; key: DictKey; icon: IconName; auth?: boolean };
const MAIN: Item[] = [
  { href: "/app", key: "nav.overview", icon: "home" },
  { href: "/app/scanner", key: "nav.scanner", icon: "scan" },
  { href: "/app/academy", key: "nav.academy", icon: "book" },
  { href: "/app/challenges", key: "nav.challenges", icon: "trophy" },
  { href: "/app/radar", key: "nav.radar", icon: "radar" },
];
const PERSONAL: Item[] = [
  { href: "/app/history", key: "nav.history", icon: "history", auth: true },
  { href: "/app/profile", key: "nav.profile", icon: "user", auth: true },
  { href: "/app/family", key: "nav.family", icon: "family", auth: true },
];
const MOBILE: Item[] = [
  { href: "/app", key: "nav.home", icon: "home" },
  { href: "/app/scanner", key: "nav.scanner", icon: "scan" },
  { href: "/app/academy", key: "nav.academy", icon: "book" },
  { href: "/app/challenges", key: "nav.challenges", icon: "trophy" },
  { href: "/app/profile", key: "nav.profile", icon: "user" },
];

export function isActive(path: string, href: string) {
  return href === "/app" ? path === "/app" : path === href || path.startsWith(href + "/");
}

export function LangSwitch({ dark = false }: { dark?: boolean }) {
  const { lang, setLang, t } = useApp();
  const opts: { v: Lang; l: string }[] = [{ v: "kk", l: "Қаз" }, { v: "ru", l: "Рус" }, { v: "en", l: "Eng" }];
  return (
    <div role="group" aria-label={`${t("nav.language")} / Тіл / Language`} className="inline-flex gap-0.5 rounded-[var(--radius-field)] p-0.5">
      {opts.map((o) => (
        <button key={o.v} type="button" aria-pressed={lang === o.v} onClick={() => setLang(o.v)} lang={o.v}
          className={`min-h-9 min-w-11 rounded-[8px] px-2 text-sm font-medium ${lang === o.v
            ? (dark ? "bg-white text-brand" : "bg-brand text-white")
            : (dark ? "text-mint hover:text-white" : "text-ink-soft hover:text-ink")}`}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

type Notif = { id: string; kind: string; title: string; body: string; link: string | null; read: boolean; created_at: string };
const LEGACY: Record<string, string> = { "/academy/review": "/app/academy/review", "/achievements": "/app/challenges", "/family": "/app/family" };

function Notifications() {
  const { t } = useApp();
  const { data, reload } = useApi<Notif[]>("/notifications");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const unread = (data || []).filter((n) => !n.read).length;
  const text = (n: Notif) => {
    const k = `notif.${n.body.split(":")[0]}` as DictKey;
    return t(k) === k ? n.title : t(k);
  };
  async function markRead() {
    await api("/notifications/read", { method: "POST" }).catch(() => null);
    reload();
  }
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}
        aria-label={`${t("notif.title")}${unread ? `, ${unread} ${t("notif.unread")}` : ""}`}
        className="btn btn-ghost btn-icon relative">
        <Icon name="bell" />
        {unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-danger-fill ring-2 ring-felt" />}
      </button>
      {open && (
        <div className="sheet absolute right-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] p-2">
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="font-semibold">{t("notif.title")}</p>
            {unread > 0 && <button type="button" onClick={markRead} className="text-sm font-medium text-sky hover:underline">{t("notif.read")}</button>}
          </div>
          {!data?.length ? <p className="px-2 py-4 text-sm text-ink-soft">{t("notif.empty")}</p> : (
            <ul className="max-h-80 overflow-y-auto">
              {data.map((n) => (
                <li key={n.id}>
                  <Link href={n.link ? (LEGACY[n.link] ?? n.link) : "/app"} onClick={() => setOpen(false)}
                    className="flex gap-3 rounded-[8px] px-2 py-2.5 hover:bg-paper">
                    <span aria-hidden="true" className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-line" : "bg-accent"}`} />
                    <span className="text-sm">{text(n)}<span className="mt-0.5 block text-xs text-ink-faint">{new Date(n.created_at + "Z").toLocaleString()}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function NavLink({ item, onClick }: { item: Item; onClick?: () => void }) {
  const { t } = useApp();
  const path = usePathname();
  const active = isActive(path, item.href);
  return (
    <Link href={item.href} onClick={onClick} aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-[var(--radius-field)] px-3 text-[0.95rem] font-medium transition-colors ${active ? "bg-brand text-white" : "text-ink-soft hover:bg-paper hover:text-ink"}`}>
      <Icon name={item.icon} className={`h-5 w-5 ${active ? "text-mint" : ""}`} />
      {t(item.key)}
    </Link>
  );
}

function OfflineBanner() {
  const { t } = useApp();
  const [off, setOff] = useState(false);
  useEffect(() => {
    const sync = () => setOff(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  if (!off) return null;
  return <p role="status" className="bg-caution-soft px-5 py-2.5 text-center text-sm font-medium text-caution">{t("common.offline")}</p>;
}

function AppShell({ children }: { children: React.ReactNode }) {
  const { t, user, setUser } = useApp();
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);

  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    router.push("/");
  }

  const groups = (close?: () => void) => (
    <>
      <p className="px-3 pb-1.5 text-xs font-semibold text-ink-faint">{t("nav.group.main")}</p>
      <nav aria-label={t("nav.group.main")} className="flex flex-col gap-0.5">
        {MAIN.map((i) => <NavLink key={i.href} item={i} onClick={close} />)}
      </nav>
      {user && (
        <>
          <p className="mt-6 px-3 pb-1.5 text-xs font-semibold text-ink-faint">{t("nav.group.personal")}</p>
          <nav aria-label={t("nav.group.personal")} className="flex flex-col gap-0.5">
            {PERSONAL.map((i) => <NavLink key={i.href} item={i} onClick={close} />)}
            {STAFF.has(user.role) && <NavLink item={{ href: "/admin", key: "nav.admin", icon: "shield" }} onClick={close} />}
          </nav>
        </>
      )}
    </>
  );

  const account = (
    <div className="space-y-1">
      {user && <NavLink item={{ href: "/app/settings", key: "nav.settings", icon: "settings" }} />}
      <Link href="/#faq" className="flex min-h-11 items-center gap-3 rounded-[var(--radius-field)] px-3 text-[0.95rem] font-medium text-ink-soft hover:bg-paper hover:text-ink">
        <Icon name="help" />{t("nav.help")}
      </Link>
      <div className="px-1 py-2"><LangSwitch /></div>
      {user ? (
        <div className="flex items-center gap-3 rounded-[var(--radius-field)] border border-line p-2.5">
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft font-display font-bold text-brand">
            {user.display_name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{user.display_name}</span>
            <span className="block truncate text-xs text-ink-faint">{user.email}</span>
          </span>
          <button type="button" onClick={signOut} aria-label={t("nav.signout")} title={t("nav.signout")} className="btn btn-ghost btn-icon shrink-0">
            <Icon name="logout" />
          </button>
        </div>
      ) : (
        <div className="grid gap-2">
          <Link href="/login" className="btn btn-primary w-full">{t("nav.signin")}</Link>
          <Link href="/register" className="btn btn-quiet w-full">{t("nav.register")}</Link>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50">{t("common.skip")}</a>

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-felt px-3 py-5 lg:flex">
        <Link href="/" className="mb-7 flex items-center gap-2.5 px-3 text-brand" aria-label="QORGAN">
          <Logo className="h-6 w-9" />
          <span className="font-display text-lg font-extrabold tracking-[0.06em]">QORGAN</span>
        </Link>
        <div className="flex-1 overflow-y-auto">{groups()}</div>
        <div className="mt-4 border-t border-line pt-3">{account}</div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-paper/90 px-4 backdrop-blur lg:px-10">
          <Link href="/" className="flex items-center gap-2 text-brand lg:hidden" aria-label="QORGAN">
            <Logo className="h-5 w-8" />
            <span className="font-display font-extrabold tracking-[0.06em]">QORGAN</span>
          </Link>
          <p className="hidden text-sm text-ink-faint lg:block">{t("brand.slogan")}</p>
          <div className="flex items-center gap-1">
            {user && <Notifications />}
            {!user && <Link href="/login" className="btn btn-quiet hidden sm:inline-flex lg:hidden">{t("nav.signin")}</Link>}
            <button type="button" onClick={() => setMenu(true)} aria-expanded={menu} aria-controls="app-menu" aria-label={t("nav.menu")}
              className="btn btn-ghost btn-icon lg:hidden"><Icon name="menu" /></button>
          </div>
        </header>
        <DemoBanner />
        <OfflineBanner />
        <main id="main" className="pb-28 lg:pb-0">{children}</main>
      </div>

      <nav aria-label={t("nav.group.main")} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-felt pb-[env(safe-area-inset-bottom)] lg:hidden">
        {MOBILE.map((i) => {
          const href = i.href === "/app/profile" && !user ? "/login" : i.href;
          const active = isActive(path, i.href);
          return (
            <Link key={i.href} href={href} aria-current={active ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-center text-[0.72rem] leading-tight ${active ? "font-semibold text-brand" : "text-ink-soft"}`}>
              <span className={`grid h-7 w-12 place-items-center rounded-full ${active ? "bg-accent-soft" : ""}`}><Icon name={i.icon} /></span>
              {t(i.key)}
            </Link>
          );
        })}
      </nav>

      {menu && (
        <div id="app-menu" role="dialog" aria-modal="true" aria-label={t("nav.menu")} className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label={t("common.cancel")} className="absolute inset-0 bg-ink/40" onClick={() => setMenu(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[min(22rem,88vw)] flex-col overflow-y-auto bg-felt p-4">
            <div className="mb-4 flex justify-end">
              <button type="button" onClick={() => setMenu(false)} aria-label={t("common.cancel")} className="btn btn-ghost btn-icon"><Icon name="close" /></button>
            </div>
            <div className="flex-1">{groups(() => setMenu(false))}</div>
            <div className="mt-6 border-t border-line pt-3">{account}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (PUBLIC.includes(path)) return <PublicShell>{children}</PublicShell>;
  return <AppShell>{children}</AppShell>;
}
