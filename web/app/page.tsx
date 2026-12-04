"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorNote } from "@/components/ui";
import { Icon, type IconName } from "@/components/Icon";
import { TONE, VerdictIcon } from "@/components/ResultView";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { AnalysisResult, L10n, Lang } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/* Invented training examples: fictional bank, fictional domain, fictional people. */
const EXAMPLES: { key: DictKey; text: Record<Lang, string> }[] = [
  { key: "land.demo.ex.bank", text: {
    ru: "Здравствуйте! Служба безопасности Dala Bank. По вашей карте зафиксирована подозрительная операция на 148 000 ₸. Чтобы отменить её, срочно продиктуйте код из СМС или перейдите по ссылке dala-bank-secure.top в течение 10 минут.",
    kk: "Сәлеметсіз бе! Dala Bank қауіпсіздік қызметі. Картаңыз бойынша 148 000 ₸ күдікті операция тіркелді. Оны тоқтату үшін 10 минут ішінде СМС кодын айтыңыз немесе dala-bank-secure.top сілтемесіне өтіңіз.",
    en: "Hello! This is Dala Bank security. A suspicious payment of 148,000 ₸ was made with your card. To cancel it, tell us the SMS code or open dala-bank-secure.top within 10 minutes." } },
  { key: "land.demo.ex.relative", text: {
    ru: "Мама, это я, пишу с номера друга, мой телефон сломался. Срочно нужно 50 000 ₸, переведи на эту карту, потом всё объясню. Только папе пока не говори.",
    kk: "Апа, бұл менмін, досымның нөмірінен жазып отырмын, телефоным сынып қалды. Шұғыл 50 000 ₸ керек, осы картаға аудар, кейін бәрін түсіндіремін. Әкеме әзірге айтпа.",
    en: "Mum, it’s me, writing from a friend’s number, my phone broke. I urgently need 50,000 ₸, send it to this card, I’ll explain later. Don’t tell Dad yet." } },
  { key: "land.demo.ex.ok", text: {
    ru: "Привет! Завтра собрание в школе в 18:00, кабинет 204. Возьми, пожалуйста, дневник сына.",
    kk: "Сәлем! Ертең мектепте 18:00-де жиналыс, 204-кабинет. Ұлыңның күнделігін ала кел.",
    en: "Hi! There’s a school meeting tomorrow at 18:00 in room 204. Please bring our son’s diary." } },
];

function ProductPreview() {
  const { t, lang } = useApp();
  const parts: Record<Lang, [string, boolean][]> = {
    ru: [["Здравствуйте! ", false], ["Служба безопасности", true], [" Dala Bank. Чтобы отменить операцию, ", false], ["срочно", true], [" ", false], ["продиктуйте код из СМС", true], [" в течение ", false], ["10 минут", true], [".", false]],
    kk: [["Сәлеметсіз бе! Dala Bank ", false], ["қауіпсіздік қызметі", true], [". Операцияны тоқтату үшін ", false], ["10 минут ішінде", true], [" ", false], ["СМС кодын айтыңыз", true], [".", false]],
    en: [["Hello! This is Dala Bank ", false], ["security", true], [". To cancel the payment, ", false], ["tell us the SMS code", true], [" ", false], ["within 10 minutes", true], [".", false]],
  };
  const signs: Record<Lang, string[]> = {
    ru: ["Просят одноразовый код", "Представляются официальным лицом", "Давят срочностью"],
    kk: ["Бір реттік кодты сұрайды", "Ресми тұлға ретінде таныстырады", "Асықтырады"],
    en: ["Asks for a one-time code", "Claims to be an official", "Creates urgency"],
  };
  let n = 0;
  return (
    <figure className="relative">
      <div className="sheet overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3 text-sm text-ink-faint">
          <Icon name="scan" className="h-4 w-4" />{t("nav.scanner")}
          <span className="chip ml-auto">{t("land.demo.badge")}</span>
        </div>
        <div className="space-y-4 p-5">
          <div className={`flex items-center gap-3 rounded-[var(--radius-field)] px-4 py-3 ${TONE.DANGEROUS.soft} ${TONE.DANGEROUS.text}`}>
            <VerdictIcon v="DANGEROUS" />
            <span className="font-display text-lg font-bold">{lang === "kk" ? "Қауіпті" : lang === "en" ? "Dangerous" : "Опасно"}</span>
          </div>
          <p className="rounded-[var(--radius-field)] bg-paper p-4 leading-relaxed">
            {parts[lang].map(([s, m], i) => m
              ? <span key={i}><span className="mark-evidence">{s}</span><sup className="mark-ref">{++n}</sup></span>
              : <span key={i}>{s}</span>)}
          </p>
          <ol className="space-y-2 text-sm">
            {signs[lang].map((s, i) => (
              <li key={s} className="flex items-center gap-2.5">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-mark text-[0.7rem] font-bold">{i + 1}</span>{s}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-ink-faint">{t("land.preview.caption")}</figcaption>
    </figure>
  );
}

function Demo() {
  const { t, lang } = useApp();
  const [ex, setEx] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [res, setRes] = useState<AnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const value = text ?? EXAMPLES[ex].text[lang];
  async function run() {
    setBusy(true); setErr(null);
    try { setRes(await api<AnalysisResult>("/analyze/text", { body: { text: value, lang } })); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
    finally { setBusy(false); }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <div role="radiogroup" aria-label={t("land.demo.title")} className="flex flex-wrap gap-2">
          {EXAMPLES.map((e, i) => (
            <button key={e.key} type="button" role="radio" aria-checked={ex === i && text === null}
              onClick={() => { setEx(i); setText(null); setRes(null); }}
              className={`min-h-10 rounded-full px-4 text-sm font-medium ${ex === i && text === null ? "bg-white text-brand" : "bg-white/10 text-white hover:bg-white/20"}`}>
              {t(e.key)}
            </button>
          ))}
        </div>
        <label htmlFor="demo-text" className="sr-only">{t("land.demo.title")}</label>
        <textarea id="demo-text" rows={6} maxLength={2000} value={value} onChange={(e) => { setText(e.target.value); setRes(null); }}
          className="field mt-4 resize-y leading-relaxed" />
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={run} disabled={busy || !value.trim()} className="btn btn-lg bg-mint text-brand hover:bg-white">
            {busy ? t("check.checking") : t("land.demo.run")}
          </button>
          <Link href="/app/scanner" className="btn btn-lg text-white ring-1 ring-white/40 hover:bg-white/10">{t("land.demo.full")}</Link>
        </div>
        <ErrorNote text={err} />
      </div>
      <div aria-live="polite">
        {res ? (
          <div className="sheet p-5 text-ink">
            <div className="flex items-center justify-between gap-3">
              <div className={`flex items-center gap-3 ${TONE[res.verdict].text}`}>
                <VerdictIcon v={res.verdict} />
                <p className="font-display text-xl font-bold">{res.verdict_label}</p>
              </div>
              <span className="chip">{t("land.demo.badge")}</span>
            </div>
            {res.category_label && res.verdict !== "NO_OBVIOUS_THREAT_INDICATORS" && <p className="mt-2 font-medium">{res.category_label}</p>}
            <p className="mt-2 text-sm text-ink-soft">{res.uncertainty.text}</p>
            <h3 className="mt-5 text-sm font-semibold">{t("land.demo.signs")}</h3>
            {res.reasons.length ? (
              <ol className="mt-2 space-y-2">
                {res.reasons.slice(0, 5).map((r, i) => (
                  <li key={r.signal} className="flex gap-2.5 text-sm">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-mark text-[0.7rem] font-bold">{i + 1}</span>
                    <span><span className="font-semibold">{r.title}</span><span className="block text-ink-soft">{r.why}</span></span>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-2 text-sm text-ink-soft">{t("land.demo.none")}</p>}
          </div>
        ) : (
          <div className="grid h-full min-h-48 place-items-center rounded-[var(--radius-sheet)] border border-dashed border-white/30 p-6 text-center text-mint">
            <p className="max-w-xs text-sm">{t("land.demo.sub")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

type Comp = { id: string; name: L10n; summary: L10n };

export default function Landing() {
  const { t, pick } = useApp();
  const comps = useApi<Comp[]>("/academy/competencies");
  const quick: { href: string; icon: IconName; title: DictKey; d: DictKey }[] = [
    { href: "/app/scanner", icon: "message", title: "check.mode.text", d: "land.quick.text" },
    { href: "/app/scanner/screenshot", icon: "image", title: "check.mode.screenshot", d: "land.quick.shot" },
    { href: "/app/scanner/link", icon: "link", title: "check.mode.link", d: "land.quick.link" },
    { href: "/app/scanner/qr", icon: "qr", title: "check.mode.qr", d: "land.quick.qr" },
  ];
  const feats: { icon: IconName; k: DictKey; d: DictKey }[] = [
    { icon: "scan", k: "land.feat.detect", d: "land.feat.detect.d" },
    { icon: "sparkle", k: "land.feat.explain", d: "land.feat.explain.d" },
    { icon: "book", k: "land.feat.academy", d: "land.feat.academy.d" },
    { icon: "trophy", k: "land.feat.challenges", d: "land.feat.challenges.d" },
  ];
  const game: { icon: IconName; k: DictKey; d: DictKey }[] = [
    { icon: "flame", k: "land.game.streak", d: "land.game.streak.d" },
    { icon: "star", k: "land.game.xp", d: "land.game.xp.d" },
    { icon: "target", k: "land.game.missions", d: "land.game.missions.d" },
    { icon: "trophy", k: "land.game.badges", d: "land.game.badges.d" },
  ];
  const wrap = "mx-auto max-w-7xl px-5 lg:px-8";

  return (
    <>
      {/* 1. Hero */}
      <section aria-labelledby="hero" className="border-b border-line bg-felt">
        <div className={`${wrap} grid items-center gap-12 py-14 lg:grid-cols-[1.1fr_1fr] lg:py-20`}>
          <div>
            <p className="chip bg-accent-soft text-brand"><Icon name="shield" className="h-4 w-4" />{t("brand.slogan")}</p>
            <h1 id="hero" className="mt-5 text-[2.5rem] font-extrabold leading-[1.05] text-brand sm:text-5xl lg:text-[3.6rem]">{t("land.hero.title")}</h1>
            <p className="mt-6 max-w-xl text-lg text-ink-soft">{t("land.hero.sub")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/app/scanner" className="btn btn-primary btn-lg">{t("land.cta")}<Icon name="arrow" className="h-4 w-4" /></Link>
              <Link href="#how" className="btn btn-quiet btn-lg">{t("land.hero.how")}</Link>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-ink-faint"><Icon name="check" className="h-4 w-4 text-clear" />{t("land.hero.free")}</p>
          </div>
          <ProductPreview />
        </div>
      </section>

      {/* Quick entry, e-government style service tiles */}
      <section aria-labelledby="quick" className={`${wrap} py-12`}>
        <h2 id="quick" className="text-xl font-bold">{t("land.quick.title")}</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quick.map((q) => (
            <li key={q.href}>
              <Link href={q.href} className="tile group flex h-full items-start gap-4 p-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-field)] bg-accent-soft text-brand"><Icon name={q.icon} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between font-display font-bold">{t(q.title)}<Icon name="chevron" className="h-4 w-4 text-ink-faint transition-transform group-hover:translate-x-0.5" /></span>
                  <span className="mt-1 block text-sm text-ink-soft">{t(q.d)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 2. How it works */}
      <section id="how" aria-labelledby="how-t" className="scroll-mt-20 border-y border-line bg-felt">
        <div className={`${wrap} py-16`}>
          <h2 id="how-t" className="text-3xl font-bold text-brand">{t("land.how.title")}</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {([1, 2, 3] as const).map((i) => (
              <li key={i} className="relative">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-brand font-display text-lg font-bold text-white">{i}</span>
                <h3 className="mt-4 text-xl font-bold">{t(`land.how.${i}` as DictKey)}</h3>
                <p className="mt-2 text-ink-soft">{t(`land.how.${i}d` as DictKey)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 3. Features */}
      <section id="features" aria-labelledby="feat-t" className={`${wrap} scroll-mt-20 py-16`}>
        <h2 id="feat-t" className="max-w-2xl text-3xl font-bold text-brand">{t("land.feat.title")}</h2>
        <ul className="mt-10 grid gap-4 md:grid-cols-2">
          {feats.map((f) => (
            <li key={f.k} className="sheet flex gap-5 p-6">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--radius-field)] bg-brand text-mint"><Icon name={f.icon} className="h-6 w-6" /></span>
              <div>
                <h3 className="text-lg font-bold">{t(f.k)}</h3>
                <p className="mt-1.5 text-ink-soft">{t(f.d)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* 4. Interactive demo — the one dark, bold section */}
      <section aria-labelledby="demo-t" className="bg-brand text-white">
        <div className={`${wrap} py-16`}>
          <h2 id="demo-t" className="text-3xl font-bold">{t("land.demo.title")}</h2>
          <p className="mt-3 max-w-2xl text-mint">{t("land.demo.sub")}</p>
          <div className="mt-8"><Demo /></div>
        </div>
      </section>

      {/* 5. Education */}
      <section aria-labelledby="edu-t" className={`${wrap} grid gap-10 py-16 lg:grid-cols-2 lg:items-center`}>
        <div>
          <h2 id="edu-t" className="text-3xl font-bold text-brand">{t("land.edu.title")}</h2>
          <p className="mt-4 text-lg text-ink-soft">{t("land.edu.sub")}</p>
          <Link href="/app/academy/diagnostic" className="btn btn-primary btn-lg mt-8">{t("land.edu.cta")}</Link>
        </div>
        <div className="sheet p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">{t("land.edu.profile")}</h3>
            <span className="chip">{t("land.edu.empty")}</span>
          </div>
          <ul className="mt-5 space-y-3.5">
            {(comps.data || []).map((c) => (
              <li key={c.id}>
                <p className="text-sm font-medium">{pick(c.name)}</p>
                <div className="mt-1.5 h-2 rounded-full bg-paper ring-1 ring-inset ring-line" />
              </li>
            ))}
            {comps.loading && Array.from({ length: 8 }).map((_, i) => <li key={i} className="skeleton h-8" />)}
          </ul>
        </div>
      </section>

      {/* 6. Gamification */}
      <section aria-labelledby="game-t" className="border-y border-line bg-felt">
        <div className={`${wrap} py-16`}>
          <h2 id="game-t" className="text-3xl font-bold text-brand">{t("land.game.title")}</h2>
          <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {game.map((g) => (
              <li key={g.k}>
                <span className="grid h-11 w-11 place-items-center rounded-full bg-accent-soft text-brand"><Icon name={g.icon} /></span>
                <h3 className="mt-4 font-bold">{t(g.k)}</h3>
                <p className="mt-1.5 text-sm text-ink-soft">{t(g.d)}</p>
              </li>
            ))}
          </ul>
          <Link href="/app/challenges" className="btn btn-quiet mt-10">{t("nav.challenges")}</Link>
        </div>
      </section>

      {/* 7. Privacy */}
      <section aria-labelledby="priv-t" className={`${wrap} grid gap-10 py-16 lg:grid-cols-[1fr_1.3fr]`}>
        <div>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-brand text-mint"><Icon name="lock" className="h-6 w-6" /></span>
          <h2 id="priv-t" className="mt-5 text-3xl font-bold text-brand">{t("land.priv.title")}</h2>
          <Link href="/privacy-notice" className="mt-5 inline-block font-semibold text-sky underline underline-offset-4">{t("land.priv.more")}</Link>
        </div>
        <ul className="space-y-4">
          {(["land.priv.1", "land.priv.2", "land.priv.3", "land.priv.4"] as DictKey[]).map((k) => (
            <li key={k} className="flex gap-3">
              <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-clear" />
              <p>{t(k)}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* 8. FAQ */}
      <section id="faq" aria-labelledby="faq-t" className="scroll-mt-20 border-t border-line bg-felt">
        <div className="mx-auto max-w-3xl px-5 py-16">
          <h2 id="faq-t" className="text-3xl font-bold text-brand">{t("land.faq.title")}</h2>
          <div className="mt-8 divide-y divide-line border-y border-line">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <details key={i} className="group py-1">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {t(`land.faq.q${i}` as DictKey)}
                  <Icon name="chevron" className="h-5 w-5 shrink-0 text-ink-faint transition-transform group-open:rotate-90" />
                </summary>
                <p className="pb-5 text-ink-soft">{t(`land.faq.a${i}` as DictKey)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
