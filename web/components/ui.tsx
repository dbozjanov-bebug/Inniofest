"use client";

import Link from "next/link";
import { useApp } from "@/lib/app-context";
import { Icon, type IconName } from "./Icon";

export function Page({ title, lede, children, wide = false, actions }: {
  title: string; lede?: string; children: React.ReactNode; wide?: boolean; actions?: React.ReactNode;
}) {
  return (
    <div className={`enter mx-auto w-full ${wide ? "max-w-6xl" : "max-w-3xl"} px-4 py-8 sm:px-6 lg:py-12`}>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="prose-measure">
          <h1 className="text-[2rem] font-bold leading-[1.1] sm:text-[2.5rem]">{title}</h1>
          {lede && <p className="mt-3 text-lg text-ink-soft">{lede}</p>}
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

export function Loading({ rows = 3 }: { rows?: number }) {
  const { t } = useApp();
  return (
    <div role="status" aria-live="polite" className="space-y-3 py-2">
      <span className="sr-only">{t("common.loading")}</span>
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="skeleton h-20" />)}
    </div>
  );
}

export function Empty({ icon = "sparkle", title, text, action }: { icon?: IconName; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-sheet)] border border-dashed border-line-strong/40 bg-felt px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-brand"><Icon name={icon} className="h-6 w-6" /></span>
      <p className="mt-4 font-display text-lg font-bold">{title}</p>
      {text && <p className="mt-1.5 max-w-md text-sm text-ink-soft">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ icon, label, value, sub, children }: { icon: IconName; label: string; value: React.ReactNode; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="sheet p-5">
      <dt className="flex items-start gap-2 text-sm leading-snug text-ink-soft"><Icon name={icon} className="mt-0.5 h-4 w-4 shrink-0 text-brand-2" />{label}</dt>
      <dd className="num mt-2 font-display text-3xl font-extrabold text-brand">{value}</dd>
      {children && <dd className="mt-2">{children}</dd>}
      {sub && <dd className="mt-1 text-xs text-ink-faint">{sub}</dd>}
    </div>
  );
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
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-brand" : "bg-line"}`}>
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
          className={`min-h-9 rounded-[8px] px-3 text-sm font-medium ${value === o.value ? "bg-brand text-felt" : "text-ink-soft hover:text-ink"}`}>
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
      <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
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
