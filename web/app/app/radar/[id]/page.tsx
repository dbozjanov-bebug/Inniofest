"use client";

import Link from "next/link";
import { use } from "react";
import { Icon } from "@/components/Icon";
import { ErrorNote, Loading, Page, fmtDate } from "@/components/ui";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import { freshness, type Threat, useLabel } from "@/lib/radar";
import { useApi } from "@/lib/useApi";

const LANG: Record<string, string> = { kk: "Қазақша", ru: "Русский", en: "English" };

export default function ThreatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, pick, lang } = useApp();
  const label = useLabel();
  const { data: th, error, reload } = useApi<Threat>(`/threats/${encodeURIComponent(id)}`);
  const back = <Link href="/app/radar" className="btn btn-ghost -ml-3 min-h-9 px-3"><Icon name="back" className="h-4 w-4" />{t("rad2.back")}</Link>;

  if (error && !th) return (
    <Page title={t("radar.title")}>
      <div className="space-y-4">{back}
        <ErrorNote text={error === "not_found" ? t("rad2.notfound") : errText(t, error)} />
        {error !== "not_found" && <button type="button" className="btn btn-quiet" onClick={reload}>{t("common.retry")}</button>}
      </div>
    </Page>
  );
  if (!th) return <Page title={t("radar.title")}><Loading rows={4} /></Page>;

  const f = freshness(th.last_confirmed);
  return (
    <div className="enter mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:py-12">
      {back}
      <header className="mt-4 border-b border-line pb-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-semibold text-danger">{label("cat", th.category)}</span>
          <span className="flex items-center gap-1 text-clear"><Icon name="check" className="h-4 w-4" />{t(`radar.status.${th.verification_status}` as DictKey)}</span>
          <span className="num text-ink-soft">{th.id}</span>
        </div>
        <h1 className="mt-3 text-[2rem] font-bold leading-[1.08] tracking-[-0.04em] sm:text-[2.75rem]">{pick(th.title)}</h1>
        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-ink-soft">{t("radar.confirmed")}</dt>
            <dd className="mt-1 flex items-center gap-2 font-semibold"><span aria-hidden="true" className={`h-2 w-2 rounded-full ${f.dot}`} />{th.last_confirmed ? fmtDate(th.last_confirmed, lang) : t("radar.fresh.none")}</dd>
            {th.last_confirmed && <dd className="mt-0.5 text-ink-soft">{t(f.key)}</dd>}
          </div>
          <div><dt className="text-ink-soft">{t("rad2.channels")}</dt><dd className="mt-1 font-semibold">{th.channels.map((c) => label("ch", c)).join(", ")}</dd></div>
          <div><dt className="text-ink-soft">{t("rad2.langs")}</dt><dd className="mt-1 font-semibold">{th.languages.map((l) => LANG[l] ?? l).join(", ")}</dd></div>
        </dl>
      </header>

      <section aria-labelledby="what" className="py-8">
        <h2 id="what" className="text-xl font-bold">{t("rad2.what")}</h2>
        <p className="mt-3 prose-measure text-[1.15rem] leading-[1.7]">{pick(th.description)}</p>
      </section>

      {th.recommended_actions && (
        <section aria-labelledby="do" className="rounded-[var(--radius-sheet)] bg-brand-2 p-6 text-white sm:p-8">
          <h2 id="do" className="flex items-center gap-2 text-xl font-bold text-white"><Icon name="shield" className="h-5 w-5 text-mint" />{t("rad2.do")}</h2>
          <p className="mt-3 prose-measure text-[1.05rem] text-mint">{pick(th.recommended_actions)}</p>
        </section>
      )}

      <section aria-labelledby="src" className="py-8">
        <h2 id="src" className="text-xl font-bold">{t("rad2.sources")}</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {th.sources.map((s) => (
            <li key={s.url} className="py-4">
              <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-brand underline underline-offset-2">{s.title}</a>
              <p className="mt-1 text-sm text-ink-soft">{s.publisher}, {t("rad2.retrieved")} {fmtDate(s.retrieved, lang)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-ink-soft">{t("rad2.disclaimer")}</p>
      </section>

      <Link href="/app/scanner" className="btn btn-primary btn-lg w-full whitespace-normal py-3 text-left sm:w-auto"><Icon name="scan" className="h-5 w-5 shrink-0" />{t("rad2.check")}</Link>
    </div>
  );
}
