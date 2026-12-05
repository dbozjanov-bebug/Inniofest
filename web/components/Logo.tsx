/**
 * The QORGAU mark: a Q whose tail is a check stroke. The ring is the thing being examined,
 * the tail is the verdict. "Сначала проверь. Потом доверяй."
 */
export function Logo({ className = "", tone = "brand" }: { className?: string; tone?: "brand" | "light" }) {
  const ring = tone === "light" ? "#ffffff" : "var(--color-brand)";
  const tick = tone === "light" ? "#cfe6da" : "var(--color-accent)";
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none">
      <path d="M18.81 24.18A10.6 10.6 0 1 1 24.87 12.3" stroke={ring} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M15.4 17.6l5.4 5.6L30.2 12" stroke={tick} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ className = "", tone = "brand" }: { className?: string; tone?: "brand" | "light" }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Logo className="h-7 w-7" tone={tone} />
      <span className={`text-[1.15rem] font-bold tracking-[-0.03em] ${tone === "light" ? "text-white" : "text-ink"}`}>
        Qorgau{" "}<span className={`font-semibold ${tone === "light" ? "text-mint" : "text-brand"}`}>AI</span>
      </span>
    </span>
  );
}
