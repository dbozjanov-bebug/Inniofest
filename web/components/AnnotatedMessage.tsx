"use client";

import type { Reason } from "@/lib/types";

/**
 * Renders the user's own text with highlighter marks over the evidence spans.
 * Span offsets from the API are Unicode code points (Python), so the text is
 * split with Array.from (code points), not UTF-16 indices.
 */
export function AnnotatedMessage({ text, reasons, active, onActivate }: {
  text: string; reasons: Reason[]; active: number | null; onActivate: (i: number | null) => void;
}) {
  const chars = Array.from(text);
  const cover: number[][] = chars.map(() => []);
  reasons.forEach((r, ri) => {
    for (const s of r.spans) {
      for (let i = Math.max(0, s.start); i < Math.min(chars.length, s.end); i++) cover[i].push(ri);
    }
  });
  const runs: { text: string; refs: number[] }[] = [];
  for (let i = 0; i < chars.length; i++) {
    const key = cover[i].join(",");
    const last = runs[runs.length - 1];
    if (last && last.refs.join(",") === key) last.text += chars[i];
    else runs.push({ text: chars[i], refs: [...cover[i]] });
  }
  return (
    <blockquote className="font-serif text-[1.15rem] leading-[1.75] whitespace-pre-wrap break-words text-ink">
      {runs.map((run, i) => {
        if (!run.refs.length) return <span key={i}>{run.text}</span>;
        const isActive = active !== null && run.refs.includes(active);
        const next = runs[i + 1];
        const endsMark = !next || next.refs.join(",") !== run.refs.join(",");
        return (
          <span key={i}>
            <mark className="mark-evidence text-ink" data-active={isActive}
              onMouseEnter={() => onActivate(run.refs[0])} onMouseLeave={() => onActivate(null)}>
              {run.text}
            </mark>
            {endsMark && <sup className="mark-ref" aria-hidden="true">{run.refs.map((r) => r + 1).join(",")}</sup>}
          </span>
        );
      })}
    </blockquote>
  );
}
