"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { ErrorNote } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { Lang } from "@/lib/types";

const PILLARS: [IconName, DictKey, DictKey][] = [
  ["shield", "onb.1.protect", "onb.1.protect.d"], ["book", "onb.1.learn", "onb.1.learn.d"], ["trophy", "onb.1.grow", "onb.1.grow.d"],
];
const LANGS: { v: Lang; name: string; native: string }[] = [
  { v: "kk", name: "Қазақша", native: "Қазақ тілі" }, { v: "ru", name: "Русский", native: "Русский язык" }, { v: "en", name: "English", native: "English" },
];

export default function Onboarding() {
  const { t, lang, setLang, user } = useApp();
  const [step, setStep] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function chooseLang(l: Lang) {
    setLang(l);
    if (!user) return;
    setBusy(true); setErr(null);
    try { await api("/me/preferences", { method: "PATCH", body: { language: l } }); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
    finally { setBusy(false); }
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-10 lg:py-16">
      <p className="text-sm font-medium text-ink-soft">{t("onb.step")} {step} {t("onb.of")} 3</p>
      <div className="mt-2 grid grid-cols-3 gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((i) => <span key={i} className={`h-1.5 rounded-full ${i <= step ? "bg-brand" : "bg-line"}`} />)}
      </div>

      {step === 1 && (
        <section aria-labelledby="s1" className="mt-8">
          <h1 id="s1" className="text-3xl font-bold text-brand">{t("onb.1.title")}</h1>
          <ul className="mt-8 space-y-3">
            {PILLARS.map(([i, k, d]) => (
              <li key={k} className="sheet flex gap-4 p-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-field)] bg-brand text-mint"><Icon name={i} /></span>
                <div><p className="font-display text-lg font-bold">{t(k)}</p><p className="mt-1 text-ink-soft">{t(d)}</p></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {step === 2 && (
        <section aria-labelledby="s2" className="mt-8">
          <h1 id="s2" className="text-3xl font-bold text-brand">{t("onb.2.title")}</h1>
          <p className="mt-2 text-ink-soft">{t("onb.2.d")}</p>
          <div role="radiogroup" aria-labelledby="s2" className="mt-8 grid gap-3">
            {LANGS.map((l) => (
              <button key={l.v} type="button" role="radio" aria-checked={lang === l.v} lang={l.v} disabled={busy} onClick={() => chooseLang(l.v)}
                className={`tile flex min-h-16 items-center justify-between px-5 text-left ${lang === l.v ? "border-brand ring-2 ring-brand" : ""}`}>
                <span><span className="block font-display text-lg font-bold">{l.name}</span><span className="text-sm text-ink-soft">{l.native}</span></span>
                {lang === l.v && <Icon name="check" className="h-6 w-6 text-brand" />}
              </button>
            ))}
          </div>
          <ErrorNote text={err} />
        </section>
      )}

      {step === 3 && (
        <section aria-labelledby="s3" className="mt-8">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-brand"><Icon name="target" className="h-7 w-7" /></span>
          <h1 id="s3" className="mt-5 text-3xl font-bold text-brand">{t("onb.3.title")}</h1>
          <p className="mt-3 text-lg text-ink-soft">{t("onb.3.d")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/app/academy/diagnostic" className="btn btn-primary btn-lg">{t("onb.3.cta")}</Link>
            <Link href="/app" className="btn btn-quiet btn-lg">{t("onb.3.later")}</Link>
          </div>
        </section>
      )}

      <div className="mt-10 flex items-center justify-between border-t border-line pt-5">
        {step > 1
          ? <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}><Icon name="back" className="h-4 w-4" />{t("common.back")}</button>
          : <Link href="/app" className="btn btn-ghost">{t("onb.skip")}</Link>}
        {step < 3 && <button type="button" className="btn btn-primary" onClick={() => setStep(step + 1)}>{t("onb.next")}<Icon name="arrow" className="h-4 w-4" /></button>}
      </div>
    </div>
  );
}
