"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { DICT, type DictKey } from "./dict";
import type { L10n, Lang, User } from "./types";

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: DictKey) => string;
  pick: (v: L10n | string | null | undefined) => string;
  user: User | null;
  userLoaded: boolean;
  refreshUser: () => Promise<void>;
  setUser: (u: User | null) => void;
}

const AppCtx = createContext<Ctx | null>(null);

function initialLang(): Lang {
  if (typeof window === "undefined") return "ru";
  const saved = localStorage.getItem("qorgan_lang");
  if (saved === "en" || saved === "ru" || saved === "kk") return saved;
  const nav = navigator.language.toLowerCase();
  if (nav.startsWith("kk")) return "kk";
  if (nav.startsWith("en")) return "en";
  return "ru";
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ru");
  const [user, setUser] = useState<User | null>(null);
  const [userLoaded, setUserLoaded] = useState(false);

  useEffect(() => setLangState(initialLang()), []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem("qorgan_lang", l);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const r = await api<{ user: User | null }>("/auth/me");
      setUser(r.user);
    } catch {
      setUser(null);
    } finally {
      setUserLoaded(true);
    }
  }, []);
  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const value = useMemo<Ctx>(() => ({
    lang, setLang, user, userLoaded, refreshUser, setUser,
    t: (k) => DICT[k]?.[lang] ?? String(k),
    pick: (v) => (v == null ? "" : typeof v === "string" ? v : v[lang] || v.en || ""),
  }), [lang, setLang, user, userLoaded, refreshUser]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}

export function errText(t: Ctx["t"], code: string): string {
  const base = code.split(":")[0];
  const key = `err.${base}` as DictKey;
  return key in DICT ? t(key) : t("err.generic");
}
