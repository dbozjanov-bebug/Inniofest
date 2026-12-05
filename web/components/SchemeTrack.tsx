"use client";

import Link from "next/link";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";

/** The four steps almost every scheme walks through. The same model is used in the report, on the home page
 *  and in call mode, so a person learns one picture once and recognises it everywhere. */
export const STAGES = ["contact", "trust", "pressure", "extraction"] as const;
export type StageId = (typeof STAGES)[number];

const DOT: Record<StageId, string> = {
  contact: "bg-ink text-white",
  trust: "bg-ink text-white",
  pressure: "bg-caution text-white",
  extraction: "bg-danger text-white",
};

/**
 * A horizontal (vertical on phones) four-step track. `found` holds what was seen at each step, already
 * translated; an empty list means the step was not seen. `compact` drops the step descriptions.
 */
export function SchemeTrack({ found, compact = false, label, column = false }: { found: Record<StageId, string[]>; compact?: boolean; label?: string; column?: boolean }) {
  const { t } = useApp();
  // Literal class sets so Tailwind sees them: a row from sm up, or always a column (narrow side panels).
  const c = column
    ? { ol: "relative grid gap-0", li: "relative flex gap-3 pb-5 last:pb-0", line: "absolute left-[0.9rem] top-8 h-[calc(100%-2rem)] w-[2px] bg-line", body: "min-w-0" }
    : { ol: "relative grid gap-0 sm:grid-cols-4", li: "relative flex gap-3 pb-5 sm:block sm:pb-0 sm:pr-4", line: "absolute left-[0.9rem] top-8 h-[calc(100%-2rem)] w-[2px] bg-line sm:left-9 sm:right-1 sm:top-[0.9rem] sm:h-[2px] sm:w-auto", body: "min-w-0 sm:mt-3" };
  return (
    <ol aria-label={label ?? t("an.title")} className={c.ol}>
      {STAGES.map((st, i) => {
        const items = found[st];
        const on = items.length > 0;
        return (
          <li key={st} data-stage={st} data-reached={on} className={c.li}>
            {/* connector */}
            {i < STAGES.length - 1 && (
              <span aria-hidden="true" className={c.line} />
            )}
            <span aria-hidden="true"
              className={`relative z-[1] grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold transition-colors ${on ? DOT[st] : "bg-felt text-ink-faint ring-2 ring-inset ring-line"}`}>
              {i + 1}
            </span>
            <div className={c.body}>
              <p className={`font-semibold ${on ? "" : "text-ink-soft"}`}>
                {t(`an.${st}` as DictKey)}
                <span className="sr-only">: {on ? t("an.seen") : t("an.notseen")}</span>
              </p>
              {!compact && <p className="mt-0.5 text-sm text-ink-soft">{t(`an.${st}.what` as DictKey)}</p>}
              {on ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {items.map((x) => (
                    <li key={x} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${st === "extraction" ? "bg-danger-soft text-danger" : st === "pressure" ? "bg-caution-soft text-caution" : "bg-paper text-ink ring-1 ring-line"}`}>{x}</li>
                  ))}
                </ul>
              ) : (
                <p aria-hidden="true" className="mt-2 text-xs text-ink-faint">{t("an.notseen")}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** What usually follows the furthest step seen. Phrased as a pattern, not a prediction about this sender. */
export function NextStep({ furthest }: { furthest: StageId | null }) {
  const { t } = useApp();
  if (!furthest) return null;
  const last = furthest === "extraction";
  return (
    <p className={`mt-5 rounded-[var(--radius-field)] px-4 py-3 text-sm ${last ? "bg-danger-soft text-danger" : "bg-caution-soft text-caution"}`}>
      <strong className="font-semibold">{t(last ? "an.next.now" : "an.next")}: </strong>
      {t(`an.next.${furthest}` as DictKey)}
      {last && <> <Link href="/app/help" className="font-semibold underline underline-offset-2">{t("call.do.help")}</Link></>}
    </p>
  );
}
