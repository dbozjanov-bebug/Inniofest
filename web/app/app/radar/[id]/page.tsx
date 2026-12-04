"use client";

import Link from "next/link";
import { use } from "react";
import { Icon } from "@/components/Icon";
import { ErrorNote, Loading, Page, fmtDate } from "@/components/ui";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import { type Threat, useLabel } from "@/lib/radar";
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

  return (
    <Page title={pick(th.title)}>
      <div className="-mt-4 mb-6 flex flex-wrap items-center gap-2">
        {back}
        <span className="chip bg-danger-soft text-danger">{label("cat", th.category)}</span>
        <span className="chip bg-clear-soft text-clear"><Icon name="check" className="h-3.5 w-3.5" />{t(`radar.status.${th.verification_status}` as DictKey)}</span>
        <span className="num text-xs text-ink-faint">{th.id}</span>
      </div>

      <dl className="sheet mb-8 grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4"><dt className="text-sm text-ink-soft">{t("radar.confirmed")}</dt><dd className="mt-1 font-semibold">{fmtDate(th.last_confirmed, lang)}</dd></div>
        <div className="p-4"><dt className="text-sm text-ink-soft">{t("rad2.channels")}</dt><dd className="mt-1 font-semibold">{th.channels.map((c) => label("ch", c)).join(", ")}</dd></div>
        <div className="p-4"><dt className="text-sm text-ink-soft">{t("rad2.langs")}</dt><dd className="mt-1 font-semibold">{th.languages.map((l) => LANG[l] ?? l).join(", ")}</dd></div>
      </dl>

      <section aria-labelledby="what" className="mb-8">
        <h2 id="what" className="mb-2 text-xl font-bold">{t("rad2.what")}</h2>
        <p className="prose-measure text-[1.05rem]">{pick(th.description)}</p>
      </section>

      {th.recommended_actions && (
        <section aria-labelledby="do" className="mb-8 rounded-[var(--radius-sheet)] bg-brand p-6 text-white">
          <h2 id="do" className="flex items-center gap-2 text-xl font-bold"><Icon name="shield" className="h-5 w-5 text-mint" />{t("rad2.do")}</h2>
          <p className="mt-2 prose-measure text-mint">{pick(th.recommended_actions)}</p>
        </section>
      )}

      <section aria-labelledby="src" className="mb-8">
        <h2 id="src" className="mb-3 text-xl font-bold">{t("rad2.sources")}</h2>
        <ul className="space-y-2">
          {th.sources.map((s) => (
            <li key={s.url} className="sheet p-4">
              <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-sky underline">{s.title}</a>
              <p className="mt-1 text-sm text-ink-faint">{s.publisher} · {t("rad2.retrieved")} {fmtDate(s.retrieved, lang)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-ink-faint">{t("rad2.disclaimer")}</p>
      </section>

      <Link href="/app/scanner" className="btn btn-primary btn-lg w-full whitespace-normal py-3 text-left sm:w-auto"><Icon name="scan" className="h-5 w-5 shrink-0" />{t("rad2.check")}</Link>
    </Page>
  );
}
