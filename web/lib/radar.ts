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
