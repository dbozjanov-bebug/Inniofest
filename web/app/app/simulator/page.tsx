"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";
import { ErrorNote, Loading, Page } from "@/components/ui";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { L10n } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Cat = { scenarios: { key: string; mode: string; difficulty: number; title: L10n; passed: boolean }[];
  inbox_passed: boolean; advanced_mastery: { unlocked: boolean; passed: boolean } };

export default function Simulator() {
  const { t, pick } = useApp();
  const { data, error, reload } = useApi<Cat>("/simulator");
  const modes = ["spot_red_flag", "decision", "conversation", "multi_stage"];
  const MODE_ICON: Record<string, IconName> = { spot_red_flag: "eye", decision: "target", conversation: "message", multi_stage: "alert" };
  return (
    <Page title={t("sim.title")} lede={t("sim.lede")} wide>
      {error && !data ? (
        <div className="space-y-2"><ErrorNote text={errText(t, error)} /><button type="button" className="btn btn-quiet" onClick={reload}>{t("common.retry")}</button></div>
      ) : !data ? <Loading rows={4} /> : (
        <div className="space-y-10">
          <div className="grid gap-4 md:grid-cols-2">
            <Link href="/app/simulator/inbox" className="block rounded-[var(--radius-sheet)] bg-brand p-6 text-white hover:bg-brand-2">
              <span className="flex items-center gap-2 font-display text-xl font-bold"><Icon name="message" className="h-5 w-5 text-mint" />{t("sim.mode.inbox")}</span>
              <span className="mt-1 block text-mint">{t("sim.mode.inbox.d")}</span>
              {data.inbox_passed && <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-mark"><Icon name="check" className="h-4 w-4" />{t("sim.passed")}</span>}
            </Link>
            {data.advanced_mastery.unlocked ? (
              <Link href="/app/simulator/inbox?mode=advanced_mastery" className="tile p-6">
                <span className="flex items-center gap-2 font-display text-xl font-bold"><Icon name="star" className="h-5 w-5 text-brand-2" />{t("sim.mode.advanced_mastery")}</span>
                {data.advanced_mastery.passed && <span className="mt-3 block text-sm text-clear">✓ {t("sim.passed")}</span>}
              </Link>
            ) : (
              <div className="rounded-[var(--radius-sheet)] border border-dashed border-line-strong/50 p-6" aria-disabled="true">
                <span className="flex items-center gap-2 font-display text-xl font-bold text-ink-soft"><Icon name="lock" className="h-5 w-5" />{t("sim.mode.advanced_mastery")}</span>
                <span className="mt-1 block text-sm text-ink-soft">{t("sim.locked")}</span>
              </div>
            )}
          </div>
          {modes.map((m) => {
            const list = data.scenarios.filter((s) => s.mode === m);
            if (!list.length) return null;
            return (
              <section key={m} aria-labelledby={`m-${m}`}>
                <h2 id={`m-${m}`} className="mb-3 flex items-center gap-2 text-lg font-bold"><Icon name={MODE_ICON[m] ?? "play"} className="h-5 w-5 text-brand-2" />{t(`sim.mode.${m}` as DictKey)}</h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {list.map((s) => (
                    <li key={s.key}>
                      <Link href={`/app/simulator/${s.key}`} className="tile flex h-full items-center justify-between gap-4 p-4">
                        <span className="min-w-0">
                          <span className="block font-medium">{pick(s.title)}</span>
                          <span className="text-sm text-ink-faint">{t(`ac.level${Math.min(s.difficulty, 3)}` as DictKey)}</span>
                        </span>
                        {s.passed ? <span className="chip shrink-0 bg-clear-soft text-clear"><Icon name="check" className="h-3.5 w-3.5" />{t("sim.passed")}</span>
                          : <Icon name="chevron" className="h-4 w-4 shrink-0 text-ink-faint" />}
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
