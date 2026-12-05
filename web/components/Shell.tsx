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
import { Wordmark } from "./Logo";

const STAFF = new Set(["moderator", "content_editor", "analyst", "admin"]);
/** Auth pages get a quiet shell: no section navigation competing with the form. */
const QUIET = ["/login", "/register", "/forgot-password", "/onboarding"];

type Item = { href: string; key: DictKey; icon: IconName; match: string[] };
const SECTIONS: Item[] = [
  { href: "/app/scanner", key: "nav.scanner", icon: "scan", match: ["/app/scanner", "/share"] },
  { href: "/app/call", key: "call.nav", icon: "phone", match: ["/app/call"] },
  { href: "/app/academy", key: "nav.academy", icon: "book", match: ["/app/academy", "/app/simulator", "/app/challenges"] },
  { href: "/app/radar", key: "nav.radar", icon: "radar", match: ["/app/radar"] },
];
const MOBILE: Item[] = [
  { href: "/", key: "nav.home", icon: "home", match: [] },
  ...SECTIONS,
];

export function isActive(path: string, item: { href: string; match: string[] }) {
  if (item.href === "/") return path === "/";
  return item.match.some((m) => path === m || path.startsWith(m + "/"));
}

export function LangSwitch({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  const { lang, setLang, t } = useApp();
  const opts: { v: Lang; l: string }[] = [{ v: "kk", l: "Қаз" }, { v: "ru", l: "Рус" }, { v: "en", l: "Eng" }];
  return (
    <div role="group" aria-label={`${t("nav.language")} / Тіл / Language`}
      className={`inline-flex rounded-full p-0.5 ${dark ? "bg-white/10" : "bg-paper ring-1 ring-line"}`}>
      {opts.map((o) => (
        <button key={o.v} type="button" aria-pressed={lang === o.v} onClick={() => setLang(o.v)} lang={o.v}
          className={`min-h-9 rounded-full font-medium transition-colors ${compact ? "min-w-10 px-2 text-[0.8rem]" : "min-w-11 px-2.5 text-sm"} ${lang === o.v
            ? (dark ? "bg-white text-brand-2" : "bg-felt text-ink shadow-[0_1px_2px_rgb(25_40_32/.12)]")
            : (dark ? "text-mint hover:text-white" : "text-ink-soft hover:text-ink")}`}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

type Notif = { id: string; kind: string; title: string; body: string; link: string | null; read: boolean; created_at: string };
const LEGACY: Record<string, string> = { "/academy/review": "/app/academy/review", "/achievements": "/app/challenges", "/family": "/app/family" };

/** Closes a popover on outside click or Escape. */
function useDismiss(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", h);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", h); };
  }, [open, close]);
  return box;
}

function Notifications() {
  const { t } = useApp();
  const { data, reload } = useApi<Notif[]>("/notifications");
  const [open, setOpen] = useState(false);
  const box = useDismiss(open, () => setOpen(false));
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
        className="btn btn-ghost btn-icon relative rounded-full">
        <Icon name="bell" />
        {unread > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-danger-fill ring-2 ring-felt" />}
      </button>
      {open && (
        <div className="sheet reveal absolute right-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] p-2 shadow-[var(--shadow-lift)]">
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="font-semibold">{t("notif.title")}</p>
            {unread > 0 && <button type="button" onClick={markRead} className="text-sm font-medium text-brand hover:underline">{t("notif.read")}</button>}
          </div>
          {!data?.length ? <p className="px-2 py-4 text-sm text-ink-soft">{t("notif.empty")}</p> : (
            <ul className="max-h-80 overflow-y-auto">
              {data.map((n) => (
                <li key={n.id}>
                  <Link href={n.link ? (LEGACY[n.link] ?? n.link) : "/app"} onClick={() => setOpen(false)}
                    className="flex gap-3 rounded-[8px] px-2 py-2.5 hover:bg-paper">
                    <span aria-hidden="true" className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-line" : "bg-accent"}`} />
                    <span className="text-sm">{text(n)}<span className="mt-0.5 block text-xs text-ink-soft">{new Date(n.created_at + "Z").toLocaleString()}</span></span>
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

/** Personal pages and sign-out. Everything that used to live in the sidebar stays reachable here. */
function accountLinks(role: string | undefined): { href: string; key: DictKey; icon: IconName }[] {
  const l: { href: string; key: DictKey; icon: IconName }[] = [
    { href: "/app", key: "nav.overview", icon: "home" },
    { href: "/app/history", key: "nav.history", icon: "history" },
    { href: "/app/challenges", key: "nav.challenges", icon: "trophy" },
    { href: "/app/profile", key: "nav.profile", icon: "user" },
    { href: "/app/family", key: "nav.family", icon: "family" },
    { href: "/app/settings", key: "nav.settings", icon: "settings" },
  ];
  if (role && STAFF.has(role)) l.push({ href: "/admin", key: "nav.admin", icon: "shield" });
  return l;
}

function Account() {
  const { t, user, setUser } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useDismiss(open, () => setOpen(false));
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  if (!user) {
    return <Link href="/login" className="btn btn-quiet hidden rounded-full sm:inline-flex">{t("nav.signin")}</Link>;
  }
  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    router.push("/");
  }
  return (
    <div ref={box} className="relative hidden sm:block">
      <button type="button" aria-expanded={open} aria-haspopup="true" aria-controls="acct-menu" onClick={() => setOpen(!open)}
        className="flex min-h-11 items-center gap-2 rounded-full py-1 pl-1 pr-3 ring-1 ring-line hover:ring-line-strong">
        <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-accent-soft text-sm font-bold text-brand">
          {user.display_name.slice(0, 1).toUpperCase()}
        </span>
        <span className="max-w-32 truncate text-sm font-medium">{user.display_name}</span>
        <Icon name="chevron" className={`h-4 w-4 text-ink-soft transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>
      {open && (
        <div id="acct-menu" className="sheet reveal absolute right-0 top-13 z-50 w-64 p-1.5 shadow-[var(--shadow-lift)]">
          <p className="truncate px-3 pb-2 pt-1.5 text-xs text-ink-soft">{user.email}</p>
          <ul>
            {accountLinks(user.role).map((i) => (
              <li key={i.href}>
                <Link href={i.href} className="flex min-h-10 items-center gap-3 rounded-[8px] px-3 text-sm font-medium hover:bg-paper">
                  <Icon name={i.icon} className="h-4 w-4 text-ink-soft" />{t(i.key)}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-line pt-1">
            <button type="button" onClick={signOut} className="flex min-h-10 w-full items-center gap-3 rounded-[8px] px-3 text-sm font-medium hover:bg-paper">
              <Icon name="logout" className="h-4 w-4 text-ink-soft" />{t("nav.signout")}
            </button>
          </div>
        </div>
      )}
    </div>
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

/** Mobile sheet: language, account pages, sign in/out. Opened from the top bar. */
function MobileMenu({ onClose }: { onClose: () => void }) {
  const { t, user, setUser } = useApp();
  const router = useRouter();
  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    onClose();
    router.push("/");
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div id="app-menu" role="dialog" aria-modal="true" aria-label={t("nav.menu")} className="fixed inset-0 z-50 md:hidden">
      <button type="button" aria-label={t("common.cancel")} className="absolute inset-0 bg-ink/30" onClick={onClose} />
      <div className="reveal absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[1.25rem] bg-felt px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 px-1">
          <LangSwitch />
          <button type="button" onClick={onClose} aria-label={t("common.cancel")} className="btn btn-ghost btn-icon rounded-full"><Icon name="close" /></button>
        </div>
        {user ? (
          <>
            <p className="mt-4 px-2 text-sm font-semibold">{user.display_name}<span className="block truncate text-xs font-normal text-ink-soft">{user.email}</span></p>
            <ul className="mt-2">
              {accountLinks(user.role).map((i) => (
                <li key={i.href}>
                  <Link href={i.href} onClick={onClose} className="flex min-h-12 items-center gap-3 rounded-[10px] px-2 font-medium hover:bg-paper">
                    <Icon name={i.icon} className="h-5 w-5 text-ink-soft" />{t(i.key)}
                  </Link>
                </li>
              ))}
              <li>
                <button type="button" onClick={signOut} className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-2 font-medium hover:bg-paper">
                  <Icon name="logout" className="h-5 w-5 text-ink-soft" />{t("nav.signout")}
                </button>
              </li>
            </ul>
          </>
        ) : (
          <div className="mt-5 grid gap-2">
            <Link href="/login" onClick={onClose} className="btn btn-primary btn-lg w-full">{t("nav.signin")}</Link>
            <Link href="/register" onClick={onClose} className="btn btn-quiet btn-lg w-full">{t("nav.register")}</Link>
          </div>
        )}
        <ul className="mt-4 border-t border-line pt-2 text-sm">
          <li><Link href="/app/simulator" onClick={onClose} className="flex min-h-11 items-center px-2 text-ink-soft">{t("nav.simulator")}</Link></li>
          <li><Link href="/app/help" onClick={onClose} className="flex min-h-11 items-center px-2 text-ink-soft">{t("inc.page.title")}</Link></li>
          <li><Link href="/#faq" onClick={onClose} className="flex min-h-11 items-center px-2 text-ink-soft">{t("nav.help")}</Link></li>
          <li><Link href="/privacy-notice" onClick={onClose} className="flex min-h-11 items-center px-2 text-ink-soft">{t("land.footer.privacy")}</Link></li>
        </ul>
      </div>
    </div>
  );
}

function Footer() {
  const { t } = useApp();
  return (
    <footer className="border-t border-line bg-felt">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.6fr_1fr_1fr] lg:px-8">
        <div>
          <Wordmark />
          <p className="mt-3 text-lg font-semibold tracking-[-0.01em]">{t("brand.slogan")}</p>
          <p className="mt-2 max-w-sm text-sm text-ink-soft">{t("land.footer.about")}</p>
        </div>
        <nav aria-label={t("land.footer.product")}>
          <p className="text-sm font-semibold">{t("land.footer.product")}</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            <li><Link className="hover:text-ink" href="/app/scanner">{t("nav.scanner")}</Link></li>
            <li><Link className="hover:text-ink" href="/app/call">{t("call.title")}</Link></li>
            <li><Link className="hover:text-ink" href="/app/academy">{t("nav.academy")}</Link></li>
            <li><Link className="hover:text-ink" href="/app/simulator">{t("nav.simulator")}</Link></li>
            <li><Link className="hover:text-ink" href="/app/radar">{t("nav.radar")}</Link></li>
          </ul>
        </nav>
        <nav aria-label={t("land.footer.info")}>
          <p className="text-sm font-semibold">{t("land.footer.info")}</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            <li><Link className="hover:text-ink" href="/app/help">{t("inc.page.title")}</Link></li>
            <li><Link className="hover:text-ink" href="/privacy-notice">{t("land.footer.privacy")}</Link></li>
            <li><Link className="hover:text-ink" href="/#faq">{t("land.nav.faq")}</Link></li>
          </ul>
        </nav>
      </div>
      <p className="mx-auto max-w-6xl border-t border-line px-5 py-5 text-xs text-ink-soft lg:px-8">{t("land.footer.note")}</p>
    </footer>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { t, user } = useApp();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  const quiet = QUIET.includes(path);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60]">{t("common.skip")}</a>
      <DemoBanner />
      <header className="sticky top-0 z-40 border-b border-line bg-felt/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 lg:px-8">
          <Link href="/" className="shrink-0 rounded-[8px]"><Wordmark /></Link>
          {!quiet && (
            <nav aria-label={t("nav.group.main")} className="ml-6 hidden items-center gap-1 md:flex">
              {SECTIONS.map((s) => {
                const on = isActive(path, s);
                return (
                  <Link key={s.href} href={s.href} aria-current={on ? "page" : undefined}
                    className={`relative flex min-h-11 items-center rounded-full px-4 text-[0.95rem] font-medium transition-colors ${on ? "bg-accent-soft text-brand-2" : "text-ink-soft hover:text-ink"}`}>
                    {t(s.key)}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden md:block"><LangSwitch /></div>
            {user && !quiet && <Notifications />}
            <Account />
            <button type="button" onClick={() => setMenu(true)} aria-expanded={menu} aria-controls="app-menu" aria-label={t("nav.menu")}
              className="btn btn-ghost btn-icon rounded-full md:hidden"><Icon name="menu" /></button>
          </div>
        </div>
      </header>
      <OfflineBanner />
      <main id="main" className="flex-1 pb-24 md:pb-0">{children}</main>
      <Footer />

      {!quiet && (
        <nav aria-label={t("nav.group.main")} className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-felt/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
          {MOBILE.map((i) => {
            const on = isActive(path, i);
            return (
              <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-center text-[0.72rem] leading-tight ${on ? "font-semibold text-brand-2" : "text-ink-soft"}`}>
                <span className={`grid h-7 w-14 place-items-center rounded-full transition-colors ${on ? "bg-accent-soft" : ""}`}><Icon name={i.icon} /></span>
                {t(i.key)}
              </Link>
            );
          })}
        </nav>
      )}
      {menu && <MobileMenu onClose={() => setMenu(false)} />}
    </div>
  );
}
