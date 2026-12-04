"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { User } from "@/lib/types";
import { ErrorNote, Page } from "./ui";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { t, lang, setUser } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("adult");
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const body = mode === "login" ? { email, password }
        : { email, password, display_name: name, language: lang, age_group: age, accept_privacy: consent };
      const r = await api<{ user: User }>(`/auth/${mode}`, { body });
      setUser(r.user);
      router.push(mode === "register" ? "/academy/diagnostic" : "/dashboard");
    } catch (e) {
      setErr(errText(t, e instanceof ApiError ? e.code : "generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title={t(mode === "login" ? "auth.login.title" : "auth.register.title")} lede={t("auth.why")}>
      <form onSubmit={submit} className="max-w-md space-y-4" noValidate={false}>
        {mode === "register" && (
          <div>
            <label htmlFor="name" className="lbl">{t("auth.name")}</label>
            <input id="name" className="field" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
          </div>
        )}
        <div>
          <label htmlFor="email" className="lbl">{t("auth.email")}</label>
          <input id="email" type="email" className="field" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="password" className="lbl">{t("auth.password")}</label>
          <input id="password" type="password" className="field" required minLength={mode === "register" ? 10 : 1} maxLength={128}
            value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={mode === "register" ? "pw-hint" : undefined}
            autoComplete={mode === "login" ? "current-password" : "new-password"} />
          {mode === "register" && <p id="pw-hint" className="mt-1 text-sm text-ink-soft">{t("auth.password.hint")}</p>}
        </div>
        {mode === "register" && (
          <>
            <fieldset>
              <legend className="lbl">{t("auth.age")}</legend>
              <div className="flex flex-wrap gap-4">
                {(["teen", "adult", "senior"] as const).map((a) => (
                  <label key={a} className="flex items-center gap-1.5">
                    <input type="radio" name="age" className="accent-[var(--color-ink)]" checked={age === a} onChange={() => setAge(a)} />
                    {t(`auth.age.${a}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" required className="mt-1 h-4 w-4 accent-[var(--color-ink)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>{t("auth.privacy")} — <Link href="/privacy-notice" className="text-sky underline">{t("nav.privacy")}</Link></span>
            </label>
          </>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {t(mode === "login" ? "auth.login.cta" : "auth.register.cta")}
        </button>
        <ErrorNote text={err} />
        <p className="text-sm text-ink-soft">
          {mode === "login" ? <>{t("auth.noaccount")} <Link href="/register" className="text-sky underline">{t("auth.register.cta")}</Link></>
            : <>{t("auth.hasaccount")} <Link href="/login" className="text-sky underline">{t("auth.login.cta")}</Link></>}
        </p>
      </form>
    </Page>
  );
}
