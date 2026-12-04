"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { ContactList } from "@/components/ResultView";
import { ErrorNote, Loading, Note, Page, fmtDate } from "@/components/ui";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import { type Threat, useLabel } from "@/lib/radar";
import type { Contact } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Radar = { weeks: string[]; k_anonymity: number; categories: { category: string; total: number; weekly: (number | null)[] }[] };


export default function RadarPage() {
  const { t, pick, lang } = useApp();
  const label = useLabel();
  const threats = useApi<Threat[]>("/threats");
  const radar = useApi<Radar>("/radar");
  const contacts = useApi<Contact[]>("/contacts");
  const [q, setQ] = useState("");
  const [ch, setCh] = useState("");

  const channels = useMemo(() => [...new Set((threats.data ?? []).flatMap((x) => x.channels))].sort(), [threats.data]);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (threats.data ?? []).filter((x) => (!ch || x.channels.includes(ch)) &&
      (!n || `${pick(x.title)} ${pick(x.description)} ${label("cat", x.category)}`.toLowerCase().includes(n)));
  }, [threats.data, q, ch, pick, label]);
  const maxTotal = Math.max(1, ...(radar.data?.categories.map((c) => c.total) ?? [1]));

  return (
    <Page title={t("radar.title")} lede={t("radar.lede")} wide>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="rec">
          <h2 id="rec" className="mb-4 text-xl font-bold">{t("radar.records")}</h2>
          <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <label htmlFor="rq" className="lbl">{t("rad2.search")}</label>
              <input id="rq" type="search" value={q} onChange={(e) => setQ(e.target.value)} className="field py-2" />
            </div>
            <div>
              <label htmlFor="rch" className="lbl">{t("rad2.channel")}</label>
              <select id="rch" value={ch} onChange={(e) => setCh(e.target.value)} className="field py-2 sm:w-52">
                <option value="">{t("rad2.anych")}</option>
                {channels.map((c) => <option key={c} value={c}>{label("ch", c)}</option>)}
              </select>
            </div>
          </div>
          {threats.error && !threats.data ? (
            <div className="space-y-2"><ErrorNote text={errText(t, threats.error)} /><button type="button" className="btn btn-quiet" onClick={threats.reload}>{t("common.retry")}</button></div>
          ) : !threats.data ? <Loading rows={4} /> : shown.length === 0 ? <p className="sheet p-6 text-center text-ink-soft">{t("rad2.none")}</p> : (
            <ol className="space-y-4">
              {shown.map((th) => (
                <li key={th.id}>
                  <Link href={`/app/radar/${th.id}`} className="tile group p-5 lg:p-6">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="chip bg-danger-soft text-danger">{label("cat", th.category)}</span>
                      <span className="chip bg-clear-soft text-clear"><Icon name="check" className="h-3.5 w-3.5" />{t(`radar.status.${th.verification_status}` as DictKey)}</span>
                      <span className="num text-ink-faint">{th.id}</span>
                    </div>
                    <h3 className="mt-3 text-lg font-bold leading-snug group-hover:text-brand-2">{pick(th.title)}</h3>
                    <p className="mt-1.5 line-clamp-2 text-ink-soft">{pick(th.description)}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
                      <span className="text-ink-faint">{t("radar.confirmed")}: {fmtDate(th.last_confirmed, lang)} · {th.channels.map((c) => label("ch", c)).join(", ")}</span>
                      <span className="flex items-center gap-1 font-semibold text-brand">{t("rad2.open")}<Icon name="chevron" className="h-4 w-4" /></span>
                    </div>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 text-sm text-ink-faint">{t("rad2.disclaimer")}</p>
        </section>
        <aside className="space-y-6">
          <section aria-labelledby="rep" className="sheet p-5">
            <h2 id="rep" className="mb-3 text-lg font-bold">{t("radar.reports")}</h2>
            {!radar.data ? (radar.error ? <ErrorNote text={errText(t, radar.error)} /> : <Loading rows={2} />)
              : radar.data.categories.length === 0 ? <Note>{t("radar.noreports")}</Note> : (
              <ul className="space-y-3">
                {radar.data.categories.map((c) => (
                  <li key={c.category}>
                    <div className="flex justify-between text-sm"><span className="font-medium">{label("cat", c.category)}</span><span className="num">{c.total}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-line"><div className="h-2 rounded-full bg-accent" style={{ width: `${(c.total / maxTotal) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="ct" className="sheet p-5">
            <h2 id="ct" className="mb-3 text-lg font-bold">{t("radar.contacts")}</h2>
            {contacts.data ? <ContactList contacts={contacts.data} /> : contacts.error ? <ErrorNote text={errText(t, contacts.error)} /> : <Loading rows={2} />}
          </section>
        </aside>
      </div>
    </Page>
  );
}
