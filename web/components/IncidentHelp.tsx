"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp, errText } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { Contact, L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { Icon } from "./Icon";
import { ErrorNote, fmtDate } from "./ui";

type Step = { when: "now" | "hour" | "today"; text: L10n; contacts: Contact[]; threats: { id: string; title: L10n }[] };
type Situation = { id: string; title: L10n; steps: Step[] };

const WHEN: Record<Step["when"], DictKey> = { now: "inc.when.now", hour: "inc.when.hour", today: "inc.when.today" };

function ContactChip({ c }: { c: Contact }) {
  const { pick } = useApp();
  const title = pick(c.purpose);
  if (c.kind === "phone") return (
    <a href={`tel:${c.value}`} title={title} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-2">
      <span className="num">{c.value}</span><span className="font-medium text-mint">{pick(c.organization)}</span>
    </a>
  );
  if (c.kind === "url") return (
    <a href={c.value} target="_blank" rel="noopener noreferrer" title={title} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-felt px-4 text-sm font-semibold text-brand ring-1 ring-line hover:ring-line-strong">
      {pick(c.organization)}<Icon name="arrow" className="h-4 w-4" />
    </a>
  );
  if (c.kind === "email") return (
    <a href={`mailto:${c.value}`} title={title} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-felt px-4 text-sm font-semibold text-brand ring-1 ring-line hover:ring-line-strong">
      <span translate="no">{c.value}</span>
    </a>
  );
  return null; // "instruction" contacts (your own bank) are already spelled out in the step text
}

/** "I already responded": recovery steps by situation, ordered by urgency. Content and numbers come from /incident. */
export function IncidentHelp({ headingLevel = 3, initial = null }: { headingLevel?: 2 | 3; initial?: string | null }) {
  const { t, pick, lang } = useApp();
  const q = useApi<{ situations: Situation[] }>("/incident");
  const [sel, setSel] = useState<string | null>(initial);
  const H = headingLevel === 2 ? "h2" : "h3";
  const sits = q.data?.situations ?? [];
  const cur = sits.find((s) => s.id === sel) ?? null;

  if (q.error && !q.data) return <ErrorNote text={errText(t, q.error)} />;

  return (
    <div>
      <p id="inc-pick" className="text-sm font-semibold">{t("inc.pick")}</p>
      <div role="group" aria-labelledby="inc-pick" className="mt-3 grid gap-2 sm:grid-cols-2">
        {q.loading ? [0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12" />) : sits.map((s) => (
          <button key={s.id} type="button" aria-pressed={sel === s.id} aria-controls="inc-steps" onClick={() => setSel(sel === s.id ? null : s.id)}
            className={`flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-field)] px-4 py-2.5 text-left font-medium transition-colors ${sel === s.id ? "bg-ink text-white" : "bg-felt ring-1 ring-line hover:ring-line-strong"}`}>
            {pick(s.title)}
            <Icon name="chevron" className={`h-4 w-4 shrink-0 transition-transform ${sel === s.id ? "rotate-90" : ""}`} />
          </button>
        ))}
      </div>

      <div id="inc-steps" aria-live="polite">
        {cur && (
          <div className="reveal mt-6">
            <H className="text-lg font-bold">{pick(cur.title)}</H>
            <p className="mt-1 text-sm text-ink-soft">{t("inc.calm")}</p>
            <ol className="mt-5 space-y-0">
              {cur.steps.map((st, i) => {
                const first = i === 0 || cur.steps[i - 1].when !== st.when;
                return (
                  <li key={i} className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 pb-6 last:pb-0">
                    {i < cur.steps.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[0.95rem] top-8 w-px bg-line" />}
                    <span className={`num relative grid h-8 w-8 place-items-center rounded-full text-sm font-bold ${st.when === "now" ? "bg-danger-fill text-white" : "bg-felt text-ink ring-1 ring-line"}`}>{i + 1}</span>
                    <div className="pt-1">
                      {first && <p className={`mb-1 text-xs font-semibold ${st.when === "now" ? "text-danger" : "text-ink-soft"}`}>{t(WHEN[st.when])}</p>}
                      <p className="leading-relaxed">{pick(st.text)}</p>
                      {(st.contacts.some((c) => c.kind !== "instruction") || st.threats.length > 0) && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {st.contacts.map((c) => <ContactChip key={c.id} c={c} />)}
                          {st.threats.map((th) => (
                            <Link key={th.id} href={`/app/radar/${th.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline">
                              <Icon name="radar" className="h-4 w-4" />{t("inc.radar")}: {pick(th.title)}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="mt-6 border-t border-line pt-4 text-xs text-ink-soft">
              <p>{t("inc.sources")}</p>
              <ul className="mt-2 space-y-1">
                {[...new Map(cur.steps.flatMap((st) => st.contacts).map((c) => [c.source_url + c.id, c])).values()].map((c) => (
                  <li key={c.id}>
                    {pick(c.organization)}: <a href={c.source_url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{c.source_title}</a>, {t("result.checked")} {fmtDate(c.retrieved_on, lang)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
