export function Logo({ className = "" }: { className?: string }) {
  // A crenellated wall line: "qorgan" means fortress. The gate is the accent.
  return (
    <svg viewBox="0 0 40 28" className={className} aria-hidden="true">
      <path d="M2 26V8h6v5h6V8h6v5h6V8h6v5h6v13" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="miter" />
      <rect x="16.5" y="17" width="7" height="9" rx="3.5" ry="3.5" fill="var(--color-accent)" />
    </svg>
  );
}
