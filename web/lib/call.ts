// Call companion logic, shared by the full and quick modes of /app/call. Pure functions: nothing here
// talks to the network, and the number a person types is only compared in the browser.
import type { StageId } from "@/components/SchemeTrack";

export type Answer = "yes" | "no";
export type Level = "start" | "clear" | "caution" | "danger";

/** In the order a call usually unfolds. The three on the last step are what a scheme is for. */
export const QUESTIONS: { id: string; stage: StageId }[] = [
  { id: "authority", stage: "contact" },
  { id: "story", stage: "trust" },
  { id: "account", stage: "pressure" },
  { id: "hurry", stage: "pressure" },
  { id: "switch", stage: "pressure" },
  { id: "code", stage: "extraction" },
  { id: "money", stage: "extraction" },
  { id: "app", stage: "extraction" },
];

export const isCritical = (id: string) => QUESTIONS.find((q) => q.id === id)?.stage === "extraction";

export function levelOf(a: Record<string, Answer>): Level {
  const yes = QUESTIONS.filter((q) => a[q.id] === "yes");
  if (yes.some((q) => q.stage === "extraction")) return "danger";
  if (yes.length) return "caution";
  return Object.keys(a).length ? "clear" : "start";
}

export function furthestOf(a: Record<string, Answer>): StageId | null {
  const order: StageId[] = ["contact", "trust", "pressure", "extraction"];
  let best: StageId | null = null;
  for (const q of QUESTIONS) if (a[q.id] === "yes" && (!best || order.indexOf(q.stage) > order.indexOf(best))) best = q.stage;
  return best;
}

/** What the displayed number can and cannot tell. It never proves who is calling. */
export type NumberNote = "empty" | "official" | "foreign" | "ru" | "kz" | "unclear";

/** Short official numbers from the source-cited contact list (102, 1414, …). */
export function numberNote(raw: string, officialShort: string[]): { note: NumberNote; matched?: string } {
  const digits = raw.replace(/[^\d+]/g, "");
  if (!digits.replace(/\+/g, "")) return { note: "empty" };
  const plain = digits.replace(/^\+/, "");
  if (officialShort.includes(plain)) return { note: "official", matched: plain };
  // +7 / 8 / 7 followed by ten digits: Kazakhstan numbers start 6xx or 7xx, the rest of +7 is Russia.
  const ten = /^(?:\+7|8|7)(\d{10})$/.exec(digits)?.[1];
  if (ten) return { note: /^[67]/.test(ten) ? "kz" : "ru" };
  if (digits.startsWith("+") || digits.startsWith("00")) return { note: "foreign" };
  return { note: "unclear" };
}
