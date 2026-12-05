export type Lang = "en" | "ru" | "kk";
export type L10n = Record<Lang, string>;
export type Verdict = "DANGEROUS" | "SUSPICIOUS" | "INSUFFICIENT_INFORMATION" | "NO_OBVIOUS_THREAT_INDICATORS";

export interface Span { start: number; end: number; text: string; message_index?: number }
export interface Reason { signal: string; kind: string; title: string; why: string; strength: string; critical: boolean; spans: Span[] }
export interface UrlInfo {
  input: string; defanged: string; host: string; host_unicode: string; registrable_domain: string;
  is_official: boolean; official_organization: string | null; verdict: Verdict; risk: number; known_malicious: boolean;
  signals: { id: string; label: string; detail: string | null; weight: number }[];
  live: null | { ok: boolean; final_url: string | null; title: string | null; content_type: string | null; error: string | null; blocked_reason: string | null; hops: { url: string; status: number }[] };
}
export interface Contact { id: string; category: string; kind: string; value: string; organization: L10n; purpose: L10n; source_title: string; source_url: string; retrieved_on: string; review_overdue?: boolean }
export interface AnalysisResult {
  analysis_id: string; verdict: Verdict; verdict_label: string; risk_index: number; category: string | null; category_label: string | null;
  text: string; masked_text: string; source: string;
  language: { detected: string; mixed: boolean; romanized: boolean; scripts: string[] };
  reasons: Reason[]; manipulation_patterns: { id: string; label: string }[]; urls: UrlInfo[];
  threat_matches: { id: string; title: L10n; verification_status: string; last_confirmed: string | null; sources: { title: string; url: string; publisher: string }[] }[];
  actions: string[]; contacts: Contact[];
  uncertainty: { level: "high" | "medium" | "low"; text: string; notes: { id: string; text: string }[] };
  components: { rules: number; ml: number | null; url: number; intel: boolean };
  disagreement: boolean; injection_detected: boolean; saved_to_history: boolean;
  ocr: null | { confidence?: number | null; words?: number; low_confidence?: boolean | null; warnings?: string[]; qr?: { kind: string }[] };
  qr_payload?: { kind: string; details: Record<string, unknown> };
  academy: { competency: string | null };
  conversation?: { stages?: string[]; staged?: boolean } | null;
  anatomy?: { stages: { id: string; signals: string[] }[]; reached: string[]; furthest: string | null };
}
export interface User { id: string; email: string; display_name: string; role: string; language: Lang }
export interface Option { id: string; text: L10n }
