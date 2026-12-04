"use client";

import { ContactList } from "@/components/ResultView";
import { Loading, Note, Page, fmtDate } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { Contact, L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Threat = { id: string; category: string; title: L10n; description: L10n; channels: string[]; last_confirmed: string | null;
  verification_status: string; sources: { title: string; url: string; publisher: string; retrieved: string }[] };
type Radar = { weeks: string[]; k_anonymity: number; categories: { category: string; total: number; weekly: (number | null)[] }[] };

export default function RadarPage() {
  const { t, pick, lang } = useApp();
  const threats = useApi<Threat[]>("/threats");
  const radar = useApi<Radar>("/radar");
  const contacts = useApi<Contact[]>("/contacts");
  return (
    <Page title={t("radar.title")} lede={t("radar.lede")} wide>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="rec">
          <h2 id="rec" className="mb-4 text-xl font-bold">{t("radar.records")}</h2>
          {!threats.data ? <Loading /> : (
            <ol className="space-y-5">
              {threats.data.map((th) => (
                <li key={th.id} id={th.id} className="sheet scroll-mt-20 p-5 target:ring-2 target:ring-mark">
                  <h3 className="text-lg font-bold leading-snug">{pick(th.title)}</h3>
                  <p className="mt-2 prose-measure text-ink-soft">{pick(th.description)}</p>
                  <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                    <div><dt className="inline text-ink-faint">{t("radar.confirmed")}: </dt><dd className="inline">{fmtDate(th.last_confirmed, lang)}</dd></div>
                    <div><dt className="sr-only">status</dt><dd>{t(`radar.status.${th.verification_status}` as DictKey)} · {th.id}</dd></div>
                  </dl>
                  {th.sources.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                      {th.sources.map((s) => (
                        <li key={s.url}>
                          {t("result.source")}: <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-sky underline">{s.title}</a>
                          <span className="text-ink-faint"> — {s.publisher}, {fmtDate(s.retrieved, lang)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
        <aside className="space-y-10">
          <section aria-labelledby="rep">
            <h2 id="rep" className="mb-3 text-lg font-bold">{t("radar.reports")}</h2>
            {!radar.data ? <Loading /> : radar.data.categories.length === 0 ? <Note>{t("radar.noreports")}</Note> : (
              <table className="w-full text-sm">
                <tbody>
                  {radar.data.categories.map((c) => (
                    <tr key={c.category} className="border-b border-line"><th scope="row" className="py-2 text-left font-medium">{c.category.replace(/_/g, " ")}</th><td className="py-2 text-right tabular-nums">{c.total}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section aria-labelledby="ct">
            <h2 id="ct" className="mb-3 text-lg font-bold">{t("radar.contacts")}</h2>
            {contacts.data ? <ContactList contacts={contacts.data} /> : <Loading />}
          </section>
        </aside>
      </div>
    </Page>
  );
}
