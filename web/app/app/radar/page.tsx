"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { ContactList } from "@/components/ResultView";
import { ErrorNote, Loading, Note, fmtDate } from "@/components/ui";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import { freshness, type Threat, useLabel } from "@/lib/radar";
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
  const [cat, setCat] = useState("");

  const all = useMemo(() => [...(threats.data ?? [])].sort((a, b) => (b.last_confirmed ?? "").localeCompare(a.last_confirmed ?? "")), [threats.data]);
  const channels = useMemo(() => [...new Set(all.flatMap((x) => x.channels))].sort(), [all]);
  const cats = useMemo(() => {
    const m = new Map<string, number>();
    all.forEach((x) => m.set(x.category, (m.get(x.category) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [all]);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return all.filter((x) => (!ch || x.channels.includes(ch)) && (!cat || x.category === cat) &&
      (!n || `${pick(x.title)} ${pick(x.description)} ${label("cat", x.category)}`.toLowerCase().includes(n)));
  }, [all, q, ch, cat, pick, label]);
  const maxTotal = Math.max(1, ...(radar.data?.categories.map((c) => c.total) ?? [1]));

  return (
    <div className="enter mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <header className="max-w-3xl">
        <h1 className="text-[2.25rem] font-bold leading-[1.05] tracking-[-0.04em] sm:text-[3.25rem]">{t("radar.title")}</h1>
        <p className="mt-4 text-lg text-ink-soft">{t("radar.lede")}</p>
      </header>

      {/* filters */}
      <div className="mt-10 space-y-4 border-y border-line py-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
          <div className="relative">
            <label htmlFor="rq" className="sr-only">{t("rad2.search")}</label>
            <Icon name="scan" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input id="rq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("rad2.search")} className="field pl-10" />
          </div>
          <div>
            <label htmlFor="rch" className="sr-only">{t("rad2.channel")}</label>
            <select id="rch" value={ch} onChange={(e) => setCh(e.target.value)} className="field">
              <option value="">{t("rad2.anych")}</option>
              {channels.map((c) => <option key={c} value={c}>{label("ch", c)}</option>)}
            </select>
          </div>
        </div>
        {cats.length > 1 && (
          <div role="group" aria-label={t("q.scheme")} className="flex flex-wrap gap-2">
            {[["", all.length] as [string, number], ...cats].map(([c, n]) => (
              <button key={c || "all"} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors ${cat === c ? "bg-ink text-white" : "bg-felt text-ink ring-1 ring-line hover:ring-line-strong"}`}>
                {c ? label("cat", c) : t("radar.cat.all")}<span className={`num text-xs ${cat === c ? "text-white/70" : "text-ink-soft"}`}>{n}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="rec">
          <h2 id="rec" className="sr-only">{t("radar.records")}</h2>
          {threats.error && !threats.data ? (
            <div className="space-y-2"><ErrorNote text={errText(t, threats.error)} /><button type="button" className="btn btn-quiet" onClick={threats.reload}>{t("common.retry")}</button></div>
          ) : !threats.data ? <Loading rows={4} /> : shown.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-ink-soft">{t("rad2.none")}</p>
              {(q || ch || cat) && <button type="button" className="btn btn-quiet mt-4" onClick={() => { setQ(""); setCh(""); setCat(""); }}>{t("scan2.clear")}</button>}
            </div>
          ) : (
            <ol className="divide-y divide-line">
              {shown.map((th) => {
                const f = freshness(th.last_confirmed);
                return (
                  <li key={th.id} className="py-7 first:pt-0">
                    <article>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                        <span className="font-semibold text-danger">{label("cat", th.category)}</span>
                        <span className="flex items-center gap-1.5 text-ink-soft" title={t(f.key)}>
                          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${f.dot}`} />
                          {th.last_confirmed ? <time dateTime={th.last_confirmed}>{fmtDate(th.last_confirmed, lang)}</time> : t("radar.fresh.none")}
                          <span className="sr-only">, {t(f.key)}</span>
                        </span>
                      </div>
                      <h3 className="mt-2 text-[1.45rem] font-bold leading-[1.2] tracking-[-0.025em] sm:text-[1.75rem]">
                        <Link href={`/app/radar/${th.id}`} className="hover:text-brand-2">{pick(th.title)}</Link>
                      </h3>
                      <p className="mt-3 line-clamp-3 max-w-[68ch] text-ink-soft">{pick(th.description)}</p>
                      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                        <span className="flex flex-wrap gap-1.5">{th.channels.map((c) => <span key={c} className="chip">{label("ch", c)}</span>)}</span>
                        <span className="flex items-center gap-1 text-clear"><Icon name="check" className="h-4 w-4" />{t(`radar.status.${th.verification_status}` as DictKey)}</span>
                        {th.sources[0] && (
                          <a href={th.sources[0].url} target="_blank" rel="noopener noreferrer nofollow" className="text-ink-soft underline underline-offset-2 hover:text-ink">
                            {t("result.source")}: {th.sources[0].publisher}{th.sources.length > 1 ? ` +${th.sources.length - 1}` : ""}
                          </a>
                        )}
                        <Link href={`/app/radar/${th.id}`} className="ml-auto inline-flex min-h-10 items-center gap-1.5 font-semibold text-brand hover:underline">
                          {t("rad2.open")}<Icon name="arrow" className="h-4 w-4" />
                        </Link>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="mt-6 border-t border-line pt-4 text-sm text-ink-soft">{t("rad2.disclaimer")}</p>
        </section>

        <aside className="space-y-10 lg:border-l lg:border-line lg:pl-8">
          <section aria-labelledby="rep">
            <h2 id="rep" className="text-lg font-bold">{t("radar.reports")}</h2>
            <div className="mt-4">
              {!radar.data ? (radar.error ? <ErrorNote text={errText(t, radar.error)} /> : <Loading rows={2} />)
                : radar.data.categories.length === 0 ? <Note>{t("radar.noreports")}</Note> : (
                <ul className="space-y-3">
                  {radar.data.categories.map((c) => (
                    <li key={c.category}>
                      <div className="flex justify-between text-sm"><span className="font-medium">{label("cat", c.category)}</span><span className="num">{c.total}</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-line"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${(c.total / maxTotal) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
          <section aria-labelledby="ct">
            <h2 id="ct" className="text-lg font-bold">{t("radar.contacts")}</h2>
            <div className="mt-4 [&_ul]:grid-cols-1">
              {contacts.data ? <ContactList contacts={contacts.data} /> : contacts.error ? <ErrorNote text={errText(t, contacts.error)} /> : <Loading rows={2} />}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
