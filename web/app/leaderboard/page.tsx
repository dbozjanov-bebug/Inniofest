"use client";

import Link from "next/link";
import { useState } from "react";
import { Loading, NeedSignIn, Note, Page, Segmented } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useApi } from "@/lib/useApi";

type LB = { period: string; entries: { rank: number; alias: string; xp: number; is_me: boolean }[]; me: { rank: number; xp: number } | null; opted_in: boolean };

export default function Leaderboard() {
  const { t, user, userLoaded } = useApp();
  const [scope, setScope] = useState<"weekly" | "season">("weekly");
  const { data } = useApi<LB>(user ? `/leaderboard?scope=${scope}` : null);
  return (
    <Page title={t("lb.title")} actions={<Segmented label={t("lb.title")} value={scope} onChange={setScope}
      options={[{ value: "weekly", label: t("lb.weekly") }, { value: "season", label: t("lb.season") }]} />}>
      {!userLoaded ? <Loading /> : !user ? <NeedSignIn /> : !data ? <Loading /> : (
        <div className="space-y-6">
          {!data.opted_in && <Note tone="mark">{t("lb.optin")} <Link href="/settings/privacy" className="underline">{t("nav.privacy")}</Link></Note>}
          {data.entries.length === 0 ? <p className="text-ink-soft">{t("lb.empty")}</p> : (
            <table className="w-full">
              <caption className="sr-only">{t("lb.title")} {data.period}</caption>
              <thead><tr className="border-b border-line text-left text-sm text-ink-soft"><th className="py-2 pr-4 font-medium">#</th><th className="py-2 font-medium">{t("priv.alias")}</th><th className="py-2 text-right font-medium">XP</th></tr></thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.rank} className={`border-b border-line ${e.is_me ? "bg-mark-soft font-semibold" : ""}`}>
                    <td className="py-2.5 pr-4 tabular-nums">{e.rank}</td><td className="py-2.5">{e.alias}</td><td className="py-2.5 text-right tabular-nums">{e.xp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </Page>
  );
}
