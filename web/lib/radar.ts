import { useApp } from "./app-context";
import type { DictKey } from "./dict";
import type { L10n } from "./types";

export type Threat = {
  id: string; category: string; title: L10n; description: L10n; channels: string[]; languages: string[];
  first_seen: string | null; last_confirmed: string | null; verification_status: string;
  recommended_actions: L10n | null;
  sources: { title: string; url: string; publisher: string; retrieved: string }[];
};

/** Localised label for a channel or category id, falling back to the id itself. */
export function useLabel() {
  const { t } = useApp();
  return (prefix: "ch" | "cat", v: string) => {
    const k = `${prefix}.${v}` as DictKey;
    const s = t(k);
    return s === k ? v.replace(/_/g, " ") : s;
  };
}

/** Freshness of a Radar entry from its last confirmation date. No date means "not stated", never "fresh". */
export function freshness(iso: string | null): { key: DictKey; dot: string } {
  if (!iso) return { key: "radar.fresh.none", dot: "bg-line-strong/50" };
  const days = (Date.now() - new Date(iso + "T00:00:00").getTime()) / 864e5;
  if (days <= 90) return { key: "radar.fresh.new", dot: "bg-accent" };
  if (days <= 365) return { key: "radar.fresh.mid", dot: "bg-caution-fill" };
  return { key: "radar.fresh.old", dot: "bg-line-strong" };
}
