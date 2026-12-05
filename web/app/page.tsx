"use client";

import Link from "next/link";
import { Scanner } from "@/components/Check";
import { Icon, type IconName } from "@/components/Icon";
import { STAGES, type StageId } from "@/components/SchemeTrack";
import { fmtDate } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import { freshness, useLabel, type Threat } from "@/lib/radar";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Competency = { id: string; order: number; name: L10n; summary: L10n };

const FEATURES: { icon: IconName; title: DictKey; body: DictKey; href: string }[] = [
  { icon: "message", title: "home.feat.text", body: "home.feat.text.d", href: "/app/scanner" },
  { icon: "link", title: "home.feat.link", body: "home.feat.link.d", href: "/app/scanner/link" },
  { icon: "image", title: "home.feat.image", body: "home.feat.image.d", href: "/app/scanner/screenshot" },
];

/** The mark, drawn large and faint behind the hero. Decorative. */
function HeroMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" fill="none"
      className="pointer-events-none absolute -right-24 -top-16 hidden h-[34rem] w-[34rem] text-brand opacity-[0.06] lg:block">
      <path d="M18.81 24.18A10.6 10.6 0 1 1 24.87 12.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M15.4 17.6l5.4 5.6L30.2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SectionHead({ id, title, sub, action }: { id: string; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h2 id={id} className="text-[1.75rem] font-bold sm:text-[2.25rem]">{title}</h2>
        {sub && <p className="mt-2 text-lg text-ink-soft">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

function LatestRadar() {
  const { t, pick, lang } = useApp();
  const label = useLabel();
  const q = useApi<Threat[]>("/threats");
  const items = [...(q.data ?? [])].sort((a, b) => (b.last_confirmed ?? "").localeCompare(a.last_confirmed ?? "")).slice(0, 3);
  return (
    <section aria-labelledby="radar-title" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <SectionHead id="radar-title" title={t("home.radar.title")} sub={t("home.radar.sub")}
          action={<Link href="/app/radar" className="btn btn-quiet"><Icon name="radar" className="h-4 w-4" />{t("home.radar.all")}</Link>} />
        {q.loading ? (
          <div className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-28" />)}</div>
        ) : q.error ? (
          <p className="text-ink-soft">{t("err.network_error")}</p>
        ) : items.length === 0 ? (
          <p className="text-ink-soft">{t("home.radar.empty")}</p>
        ) : (
          <ol className="divide-y divide-line border-y border-line">
            {items.map((x) => {
              const f = freshness(x.last_confirmed);
              return (
                <li key={x.id}>
                  <Link href={`/app/radar/${encodeURIComponent(x.id)}`}
                    className="group grid gap-x-10 gap-y-2 py-6 transition-colors md:grid-cols-[11rem_minmax(0,1fr)_auto] md:items-start">
                    <div className="text-sm">
                      <p className="flex items-center gap-2 font-medium"><span aria-hidden="true" className={`h-2 w-2 rounded-full ${f.dot}`} />
                        {x.last_confirmed ? fmtDate(x.last_confirmed, lang) : t("radar.fresh.none")}</p>
                      <p className="mt-1 text-ink-soft">{label("cat", x.category)}</p>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-semibold leading-snug group-hover:text-brand-2 sm:text-[1.4rem]">{pick(x.title)}</h3>
                      <p className="mt-2 line-clamp-2 max-w-[68ch] text-ink-soft">{pick(x.description)}</p>
                    </div>
                    <span className="hidden h-10 w-10 place-items-center rounded-full ring-1 ring-line transition-colors group-hover:bg-brand group-hover:text-white group-hover:ring-brand md:grid">
                      <Icon name="arrow" className="h-4 w-4" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

function AcademyPreview() {
  const { t, pick } = useApp();
  const q = useApi<Competency[]>("/academy/competencies");
  const items = [...(q.data ?? [])].sort((a, b) => a.order - b.order).slice(0, 4);
  return (
    <section aria-labelledby="academy-title" className="bg-brand-2 text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:py-24">
        <div>
          <h2 id="academy-title" className="text-[1.75rem] font-bold text-white sm:text-[2.25rem]">{t("home.academy.title")}</h2>
          <p className="mt-3 max-w-md text-lg text-mint">{t("home.academy.sub")}</p>
          <Link href="/app/academy" className="btn btn-lg mt-8 bg-white text-brand-2 hover:bg-mint">
            <Icon name="book" className="h-5 w-5" />{t("home.academy.all")}
          </Link>
        </div>
        {q.loading ? (
          <div className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-[var(--radius-field)] bg-white/10" />)}</div>
        ) : items.length > 0 ? (
          <ul className="divide-y divide-white/15 border-y border-white/15">
            {items.map((c) => (
              <li key={c.id}>
                <Link href={`/app/academy?competency=${c.id}`} className="group flex items-start gap-5 py-5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold text-white">{pick(c.name)}</span>
                    <span className="mt-1 block text-mint">{pick(c.summary)}</span>
                  </span>
                  <Icon name="arrow" className="mt-1.5 h-5 w-5 shrink-0 text-mint transition-transform group-hover:translate-x-1" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

/** The four steps every scheme takes: the idea the report, call mode and academy share. */
function SchemePath() {
  const { t } = useApp();
  const tone: Record<StageId, string> = { contact: "border-ink", trust: "border-ink", pressure: "border-caution-fill", extraction: "border-danger-fill" };
  return (
    <section aria-labelledby="path-title" className="border-t border-line bg-felt">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <SectionHead id="path-title" title={t("an.home.title")} sub={t("an.home.lede")} />
        <ol className="grid gap-8 md:grid-cols-4 md:gap-6">
          {STAGES.map((st, i) => (
            <li key={st} className={`border-t-4 pt-5 ${tone[st]}`}>
              <span className="num text-sm font-semibold text-ink-soft">{i + 1} / 4</span>
              <h3 className={`mt-1 text-2xl font-bold tracking-[-0.02em] ${st === "extraction" ? "text-danger" : st === "pressure" ? "text-caution" : ""}`}>{t(`an.${st}` as DictKey)}</h3>
              <p className="mt-2 text-ink-soft">{t(`an.${st}.what` as DictKey)}</p>
              <p className="mt-4 text-[1.05rem] font-medium italic">{t(`an.example.${st}` as DictKey)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 flex flex-col gap-5 rounded-[1.125rem] bg-paper p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
          <p className="max-w-2xl text-lg font-semibold">{t("an.home.rule")}</p>
          <Link href="/app/call" className="btn btn-primary btn-lg shrink-0"><Icon name="phone" className="h-5 w-5" />{t("an.home.call.cta")}</Link>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const { t } = useApp();
  return (
    <>
      {/* hero: the scanner is the page */}
      <section aria-labelledby="hero-title" className="relative overflow-hidden">
        <HeroMark />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16 lg:pb-24 lg:pt-20">
          <h1 id="hero-title" className="max-w-4xl text-[2.6rem] font-bold leading-[1.02] tracking-[-0.045em] sm:text-[4rem] lg:text-[4.75rem]">
            {t("land.hero.title")}
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft sm:text-xl">{t("land.hero.sub")}</p>
          <div className="mt-10 max-w-4xl">
            <Scanner />
          </div>
          <ul className="mt-6 flex max-w-4xl flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft">
            {(["home.trust.1", "home.trust.2", "home.trust.3"] as DictKey[]).map((k) => (
              <li key={k} className="flex items-center gap-2"><Icon name="check" className="h-4 w-4 text-brand" />{t(k)}</li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/app/call" className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-field)] bg-accent-soft px-4 text-sm font-semibold text-brand-2 hover:bg-accent-soft/70">
              <Icon name="phone" className="h-4 w-4" />{t("an.home.call")}<Icon name="arrow" className="h-4 w-4" />
            </Link>
            <Link href="/app/help" className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-field)] bg-danger-soft px-4 text-sm font-semibold text-danger hover:bg-danger-soft/70">
              <Icon name="alert" className="h-4 w-4" />{t("inc.title")}<Icon name="arrow" className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* what can be checked */}
      <section aria-labelledby="feat-title" className="border-t border-line bg-felt">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <SectionHead id="feat-title" title={t("home.feat.title")} />
          <ul className="grid gap-10 md:grid-cols-3 md:gap-8">
            {FEATURES.map((f) => (
              <li key={f.href} className="flex flex-col">
                <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-field)] bg-accent-soft text-brand"><Icon name={f.icon} /></span>
                <h3 className="mt-5 text-xl font-semibold">{t(f.title)}</h3>
                <p className="mt-2 flex-1 text-ink-soft">{t(f.body)}</p>
                <Link href={f.href} className="mt-4 inline-flex min-h-11 items-center gap-2 self-start font-semibold text-brand underline-offset-4 hover:underline">
                  {t("q.submit")}<Icon name="arrow" className="h-4 w-4" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* how a check works: a real sequence */}
      <section aria-labelledby="how-title" className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <SectionHead id="how-title" title={t("home.how.title")} />
          <ol className="grid gap-8 md:grid-cols-3">
            {([1, 2, 3] as const).map((i) => (
              <li key={i} className="border-t-2 border-ink pt-5">
                <span className="num text-sm font-semibold text-ink-soft">{i} / 3</span>
                <h3 className="mt-2 text-xl font-semibold">{t(`home.how.${i}` as DictKey)}</h3>
                <p className="mt-2 text-ink-soft">{t(`home.how.${i}d` as DictKey)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <SchemePath />
      <LatestRadar />
      <AcademyPreview />

      {/* privacy */}
      <section aria-labelledby="priv-title" className="border-b border-line bg-felt">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-24">
          <div>
            <span className="grid h-11 w-11 place-items-center rounded-[var(--radius-field)] bg-accent-soft text-brand"><Icon name="lock" /></span>
            <h2 id="priv-title" className="mt-5 text-[1.75rem] font-bold sm:text-[2.25rem]">{t("land.priv.title")}</h2>
            <Link href="/privacy-notice" className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-brand underline-offset-4 hover:underline">
              {t("land.priv.more")}<Icon name="arrow" className="h-4 w-4" />
            </Link>
          </div>
          <ul className="space-y-5">
            {([1, 2, 3, 4] as const).map((i) => (
              <li key={i} className="flex gap-4 text-lg">
                <Icon name="check" className="mt-1 h-5 w-5 shrink-0 text-brand" />{t(`land.priv.${i}` as DictKey)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* questions */}
      <section aria-labelledby="faq-title">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-24">
          <h2 id="faq-title" className="text-[1.75rem] font-bold sm:text-[2.25rem]">{t("land.faq.title")}</h2>
          <div className="mt-8 divide-y divide-line border-y border-line">
            {([1, 2, 3, 4, 5, 6] as const).map((i) => (
              <details key={i} className="xp group">
                <summary className="flex min-h-16 items-center justify-between gap-4 py-4 text-lg font-semibold">
                  {t(`land.faq.q${i}` as DictKey)}
                  <Icon name="chevron" className="chev h-5 w-5 shrink-0 text-ink-soft" />
                </summary>
                <p className="xp-body pb-5 text-ink-soft prose-measure">{t(`land.faq.a${i}` as DictKey)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
