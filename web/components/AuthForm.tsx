"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { User } from "@/lib/types";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { ErrorNote } from "./ui";

type Errors = Partial<Record<"name" | "email" | "password" | "confirm" | "consent", DictKey>>;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function PasswordField({ id, label, value, onChange, autoComplete, error, hint }: {
  id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string; error?: string; hint?: string;
}) {
  const { t } = useApp();
  const [show, setShow] = useState(false);
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="lbl">{label}</label>
      <div className="relative">
        <input id={id} type={show ? "text" : "password"} className="field pr-12" value={value} maxLength={128}
          onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} aria-invalid={!!error} aria-describedby={describedBy} />
        <button type="button" onClick={() => setShow(!show)} aria-label={t(show ? "auth2.hide" : "auth2.show")} aria-pressed={show}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center text-ink-soft hover:text-ink">
          <Icon name={show ? "eyeoff" : "eye"} />
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-ink-soft">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-1 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

function Form({ mode }: { mode: "login" | "register" }) {
  const { t, lang, setUser } = useApp();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("adult");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const reg = mode === "register";

  function validate(): Errors {
    const e: Errors = {};
    if (reg && !name.trim()) e.name = "auth2.name.req";
    if (!EMAIL.test(email.trim())) e.email = "auth2.email.bad";
    if (reg && password.length < 10) e.password = "auth2.short";
    if (!reg && !password) e.password = "auth2.short";
    if (reg && confirm !== password) e.confirm = "auth2.mismatch";
    if (reg && !consent) e.consent = "auth2.consent.req";
    return e;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = validate();
    setErrors(v);
    if (Object.keys(v).length) {
      document.getElementById(Object.keys(v)[0] === "consent" ? "consent" : Object.keys(v)[0])?.focus();
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const body = reg ? { email: email.trim(), password, display_name: name.trim(), language: lang, age_group: age, accept_privacy: consent }
        : { email: email.trim(), password };
      const r = await api<{ user: User }>(`/auth/${mode}`, { body });
      setUser(r.user);
      if (reg) { setOk(true); router.push("/onboarding"); }
      else router.push(next && next.startsWith("/app") ? next : "/app");
    } catch (e) {
      setErr(errText(t, e instanceof ApiError ? e.code : "generic"));
    } finally {
      setBusy(false);
    }
  }
  const fe = (k: keyof Errors) => (errors[k] ? t(errors[k]!) : undefined);

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {reg && (
        <div>
          <label htmlFor="name" className="lbl">{t("auth.name")}</label>
          <input id="name" className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname"
            aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-err" : undefined} />
          {errors.name && <p id="name-err" className="mt-1 text-sm font-medium text-danger">{fe("name")}</p>}
        </div>
      )}
      <div>
        <label htmlFor="email" className="lbl">{t("auth.email")}</label>
        <input id="email" type="email" inputMode="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
          aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} />
        {errors.email && <p id="email-err" className="mt-1 text-sm font-medium text-danger">{fe("email")}</p>}
      </div>
      <PasswordField id="password" label={t("auth.password")} value={password} onChange={setPassword}
        autoComplete={reg ? "new-password" : "current-password"} hint={reg ? t("auth.password.hint") : undefined} error={fe("password")} />
      {reg && <PasswordField id="confirm" label={t("auth2.confirm")} value={confirm} onChange={setConfirm} autoComplete="new-password" error={fe("confirm")} />}
      {reg && (
        <>
          <fieldset>
            <legend className="lbl">{t("auth.age")}</legend>
            <div className="flex flex-wrap gap-2">
              {(["teen", "adult", "senior"] as const).map((a) => (
                <label key={a} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-field)] border px-3.5 text-sm ${age === a ? "border-brand bg-accent-soft font-semibold" : "border-line-strong"}`}>
                  <input type="radio" name="age" className="accent-[var(--color-brand)]" checked={age === a} onChange={() => setAge(a)} />
                  {t(`auth.age.${a}` as DictKey)}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="flex items-start gap-2.5 text-sm">
              <input id="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-brand)]" checked={consent}
                onChange={(e) => setConsent(e.target.checked)} aria-invalid={!!errors.consent} aria-describedby={errors.consent ? "consent-err" : undefined} />
              <span>{t("auth.privacy")} — <Link href="/privacy-notice" className="text-sky underline">{t("nav.privacy")}</Link></span>
            </label>
            {errors.consent && <p id="consent-err" className="mt-1 text-sm font-medium text-danger">{fe("consent")}</p>}
          </div>
        </>
      )}
      <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy || ok}>
        {busy ? t(reg ? "auth2.busy.register" : "auth2.busy.login") : t(reg ? "auth.register.cta" : "auth.login.cta")}
      </button>
      {ok && <p role="status" className="text-sm font-medium text-clear">{t("auth2.ok.register")}</p>}
      <ErrorNote text={err} />
      {!reg && <Link href="/forgot-password" className="text-sm text-sky underline">{t("fp.link")}</Link>}
      <p className="border-t border-line pt-4 text-sm text-ink-soft">
        {reg ? <>{t("auth.hasaccount")} <Link href="/login" className="font-semibold text-sky underline">{t("auth.login.cta")}</Link></>
          : <>{t("auth.noaccount")} <Link href="/register" className="font-semibold text-sky underline">{t("auth.register.cta")}</Link></>}
      </p>
    </form>
  );
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { t } = useApp();
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[1fr_1.1fr] lg:py-16">
      <section className="hidden flex-col justify-between rounded-[var(--radius-sheet)] bg-brand p-10 text-white lg:flex">
        <Logo className="h-8 w-12 text-white" />
        <div>
          <h2 className="text-3xl font-bold leading-tight">{t("auth2.panel.title")}</h2>
          <ul className="mt-8 space-y-4">
            {(["auth2.panel.1", "auth2.panel.2", "auth2.panel.3"] as DictKey[]).map((k) => (
              <li key={k} className="flex gap-3 text-mint"><Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-accent" />{t(k)}</li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-mint">{t("auth.why")}</p>
      </section>
      <section className="mx-auto w-full max-w-md self-center">
        <h1 className="text-3xl font-bold text-brand">{t(mode === "login" ? "auth.login.title" : "auth.register.title")}</h1>
        <p className="mb-7 mt-2 text-ink-soft lg:hidden">{t("auth.why")}</p>
        <div className="mt-6"><Suspense><Form mode={mode} /></Suspense></div>
      </section>
    </div>
  );
}
