"use client";

import Link from "next/link";
import { useApp } from "@/lib/app-context";

export function Page({ title, lede, children, wide = false, actions }: {
  title: string; lede?: string; children: React.ReactNode; wide?: boolean; actions?: React.ReactNode;
}) {
  return (
    <div className={`mx-auto w-full ${wide ? "max-w-6xl" : "max-w-3xl"} px-5 py-8 lg:px-10 lg:py-12`}>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="prose-measure">
          <h1 className="text-2xl font-bold lg:text-3xl">{title}</h1>
          {lede && <p className="mt-3 text-ink-soft">{lede}</p>}
        </div>
        {actions}
      </header>
      {children}
    </div>
  );
}

export function ErrorNote({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="mt-3 rounded-[var(--radius-field)] border-l-4 border-danger bg-danger-soft px-4 py-3 text-sm text-danger">
      {text}
    </p>
  );
}

export function Note({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "mark" }) {
  return (
    <p className={`rounded-[var(--radius-field)] px-4 py-3 text-sm ${tone === "mark" ? "bg-mark-soft" : "bg-felt border border-line text-ink-soft"}`}>
      {children}
    </p>
  );
}

export function Loading() {
  const { t } = useApp();
  return <p className="py-10 text-ink-faint" aria-live="polite">{t("common.loading")}</p>;
}

export function NeedSignIn() {
  const { t } = useApp();
  return (
    <div className="sheet p-6">
      <p className="mb-4">{t("err.authentication_required")}</p>
      <Link href="/login" className="btn btn-primary">{t("nav.signin")}</Link>
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint, id }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; id: string;
}) {
  return (
    <div className="flex items-start gap-3 py-3">
      <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-ink" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-felt transition-[left] ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
      <label htmlFor={id} className="cursor-pointer">
        <span className="block font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span>}
      </label>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-[var(--radius-field)] bg-felt p-1 ring-1 ring-line">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`min-h-9 rounded-[4px] px-3 text-sm font-medium ${value === o.value ? "bg-ink text-felt" : "text-ink-soft hover:text-ink"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Meter({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}
      className="h-2 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function fmtDate(iso: string | null | undefined, lang: string) {
  if (!iso) return "—";
  const loc = lang === "kk" ? "kk-KZ" : lang === "ru" ? "ru-RU" : "en-GB";
  try {
    return new Date(iso.length === 10 ? iso + "T00:00:00" : iso + (iso.endsWith("Z") ? "" : "Z"))
      .toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return iso;
  }
}
