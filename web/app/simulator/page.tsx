"use client";

import Link from "next/link";
import { Loading, Page } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Cat = { scenarios: { key: string; mode: string; difficulty: number; title: L10n; passed: boolean }[];
  inbox_passed: boolean; advanced_mastery: { unlocked: boolean; passed: boolean } };

export default function Simulator() {
  const { t, pick } = useApp();
  const { data } = useApi<Cat>("/simulator");
  const modes = ["spot_red_flag", "decision", "conversation", "multi_stage"];
  return (
    <Page title={t("sim.title")} lede={t("sim.lede")} wide>
      {!data ? <Loading /> : (
        <div className="space-y-10">
          <div className="grid gap-4 md:grid-cols-2">
            <Link href="/simulator/inbox" className="block rounded-[var(--radius-sheet)] bg-ink p-6 text-felt">
              <span className="block text-xl font-bold">{t("sim.mode.inbox")}</span>
              <span className="mt-1 block text-felt/80">{t("sim.mode.inbox.d")}</span>
              {data.inbox_passed && <span className="mt-3 block text-sm text-mark">✓ {t("sim.passed")}</span>}
            </Link>
            {data.advanced_mastery.unlocked ? (
              <Link href="/simulator/inbox?mode=advanced_mastery" className="sheet block p-6 hover:border-ink-soft">
                <span className="block text-xl font-bold">{t("sim.mode.advanced_mastery")}</span>
                {data.advanced_mastery.passed && <span className="mt-3 block text-sm text-clear">✓ {t("sim.passed")}</span>}
              </Link>
            ) : (
              <div className="rounded-[var(--radius-sheet)] border border-dashed border-line p-6" aria-disabled="true">
                <span className="block text-xl font-bold text-ink-soft">{t("sim.mode.advanced_mastery")}</span>
                <span className="mt-1 block text-sm text-ink-soft">{t("sim.locked")}</span>
              </div>
            )}
          </div>
          {modes.map((m) => {
            const list = data.scenarios.filter((s) => s.mode === m);
            if (!list.length) return null;
            return (
              <section key={m} aria-labelledby={`m-${m}`}>
                <h2 id={`m-${m}`} className="mb-3 text-lg font-bold">{t(`sim.mode.${m}` as DictKey)}</h2>
                <ul className="divide-y divide-line border-y border-line">
                  {list.map((s) => (
                    <li key={s.key}>
                      <Link href={`/simulator/${s.key}`} className="flex items-baseline justify-between gap-4 px-2 py-3 hover:bg-felt">
                        <span className="font-medium">{pick(s.title)} <span className="ml-1 text-sm text-ink-faint">{t(`ac.level${Math.min(s.difficulty, 3)}` as DictKey)}</span></span>
                        <span className="text-sm text-clear">{s.passed ? `✓ ${t("sim.passed")}` : ""}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Page>
  );
}
