"use client";

import Link from "next/link";
import { ModeTabs, TextChecker } from "@/components/Check";
import { useApp } from "@/lib/app-context";

export default function Home() {
  const { t } = useApp();
  const slogan = t("brand.slogan").split(". ").map((s, i, a) => (i < a.length - 1 ? s + "." : s));
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 lg:px-10 lg:py-14">
      <section aria-labelledby="hero" className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
        <div>
          <h1 id="hero" className="text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.02em] lg:text-[3.6rem]">
            {slogan.map((s, i) => <span key={i} className="block">{s}</span>)}
          </h1>
          <p className="mt-6 text-lg text-ink-soft prose-measure">{t("check.lede")}</p>
        </div>
        <div>
          <h2 className="mb-4 text-xl font-bold">{t("check.title")}</h2>
          <ModeTabs />
          <TextChecker />
        </div>
      </section>

      <section className="mt-20 grid gap-10 border-t border-line pt-10 md:grid-cols-3">
        <div>
          <h2 className="text-lg font-bold">{t("landing.learn.title")}</h2>
          <p className="mt-2 text-ink-soft">{t("landing.learn.body")}</p>
          <Link href="/academy" className="mt-3 inline-block font-semibold text-sky underline underline-offset-4">{t("nav.academy")}</Link>
        </div>
        <div>
          <h2 className="text-lg font-bold">{t("landing.radar.title")}</h2>
          <p className="mt-2 text-ink-soft">{t("landing.radar.body")}</p>
          <Link href="/radar" className="mt-3 inline-block font-semibold text-sky underline underline-offset-4">{t("nav.radar")}</Link>
        </div>
        <div>
          <h2 className="text-lg font-bold">{t("landing.limits")}</h2>
          <p className="mt-2 text-ink-soft">{t("landing.limits.body")}</p>
        </div>
      </section>
    </div>
  );
}
