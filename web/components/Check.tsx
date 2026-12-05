"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { AnalysisResult, Lang } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { Icon, type IconName } from "./Icon";
import { ResultView } from "./ResultView";
import { ErrorNote } from "./ui";

// Fictional example (invented bank, invented domain).
export const EXAMPLE: Record<Lang, string> = {
  ru: "Здравствуйте! Служба безопасности Dala Bank. По вашей карте зафиксирована подозрительная операция на 148 000 ₸. Чтобы отменить её, срочно продиктуйте код из СМС или перейдите по ссылке dala-bank-secure.top в течение 10 минут.",
  kk: "Сәлеметсіз бе! Dala Bank қауіпсіздік қызметі. Картаңыз бойынша 148 000 ₸ күдікті операция тіркелді. Оны тоқтату үшін 10 минут ішінде СМС кодын айтыңыз немесе dala-bank-secure.top сілтемесіне өтіңіз.",
  en: "Hello! This is Dala Bank security. A suspicious payment of 148,000 ₸ was made with your card. To cancel it, tell us the SMS code or open dala-bank-secure.top within 10 minutes.",
};
const EXAMPLE_URL = "hxxps://dala-bank-secure[.]top/login";

export type Health = { ocr_available: boolean; url_live_inspection: boolean; model: string | null; engine: string };
export type Mode = "text" | "link" | "image";

/* ------------------------------------------------------------------ shared pieces */

export function useRunner() {
  const { t } = useApp();
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [errCode, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  async function run(fn: () => Promise<AnalysisResult>) {
    setBusy(true);
    setErr(null);
    setResult(null);
    // A short floor so the scan state is readable rather than a flicker; the request itself is not delayed.
    const floor = new Promise((r) => setTimeout(r, 650));
    try {
      const [r] = await Promise.all([fn(), floor]);
      setResult(r);
      requestAnimationFrame(() => {
        resultRef.current?.focus({ preventScroll: true });
        resultRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      });
    } catch (e) {
      await floor;
      setErr(e instanceof ApiError ? e.code : "generic");
    } finally {
      setBusy(false);
    }
  }
  const err = errCode ? errText(t, errCode) : null;
  return { result, setResult, err, setErr, busy, run, resultRef };
}

export function ResultSlot({ result, onReset, resultRef }: { result: AnalysisResult | null; onReset: () => void; resultRef: React.RefObject<HTMLDivElement | null> }) {
  const { t } = useApp();
  if (!result) return null;
  return (
    <div ref={resultRef} tabIndex={-1} aria-label={t("result.title")} className="mt-10 scroll-mt-24 outline-none">
      <ResultView r={result} onReset={onReset} />
    </div>
  );
}

const TYPES = ["image/png", "image/jpeg", "image/webp"];
/** Upload limit. The API accepts 8 MB; hosted front ends may set a lower one (Vercel caps request bodies). */
export const MAX_MB = Number(process.env.NEXT_PUBLIC_QORGAN_MAX_UPLOAD_MB) || 8;
const MAX = MAX_MB * 1024 * 1024;

function checkFile(f: File): DictKey | null {
  if (!TYPES.includes(f.type)) return "scan2.badtype";
  if (f.size > MAX) return "scan2.toobig";
  return null;
}

/** Image picker with drag and drop, paste from the clipboard and a preview. */
export function FileField({ id, label, file, setFile, accept = TYPES.join(","), capture, pasteHint }: {
  id: string; label: string; file: File | null; setFile: (f: File | null) => void; accept?: string; capture?: boolean; pasteHint?: boolean;
}) {
  const { t } = useApp();
  const [preview, setPreview] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [bad, setBad] = useState<DictKey | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const take = useCallback((f: File | null | undefined) => {
    setBad(null);
    if (!f) return;
    const e = checkFile(f);
    if (e) { setBad(e); return; }
    setFile(f);
  }, [setFile]);

  // Ctrl+V / Cmd+V anywhere on the page while this field is shown, unless the user is typing in a field.
  useEffect(() => {
    if (!pasteHint) return;
    const onPaste = (e: ClipboardEvent) => {
      const el = document.activeElement;
      if (el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "file"))) return;
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (f) { e.preventDefault(); take(f); }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [pasteHint, take]);

  async function pasteButton() {
    setBad(null);
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const type = it.types.find((x) => TYPES.includes(x));
        if (type) { const b = await it.getType(type); take(new File([b], `clipboard.${type.split("/")[1]}`, { type })); return; }
      }
      setBad("q.paste.noimage");
    } catch {
      setBad("q.paste.keys");
    }
  }

  return (
    <div>
      <p id={`${id}-label`} className="sr-only">{label}</p>
      {file && preview ? (
        <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius-field)] border border-line bg-paper p-3">
          <img src={preview} alt="" className="max-h-56 max-w-full rounded-[8px] border border-line object-contain sm:max-w-[16rem]" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium">{file.name}</p>
            <p className="text-ink-soft">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
            <button type="button" className="btn btn-quiet mt-3 min-h-10" onClick={() => { setFile(null); if (input.current) input.current.value = ""; }}>
              <Icon name="close" className="h-4 w-4" />{t("scan2.remove")}
            </button>
          </div>
        </div>
      ) : (
        <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files?.[0]); }}
          className={`flex min-h-56 flex-col items-center justify-center rounded-[var(--radius-field)] border-[1.5px] border-dashed px-6 py-8 text-center transition-colors ${over ? "border-brand bg-accent-soft" : "border-line-strong/60 bg-paper/60"}`}>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-felt text-brand ring-1 ring-line"><Icon name="upload" /></span>
          <p className="mt-3 font-medium">{t("scan2.drop")}</p>
          <p className="mt-1 text-sm text-ink-soft">{t("scan2.formats").replace("{mb}", String(MAX_MB))}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <label htmlFor={id} className="btn btn-primary cursor-pointer">{t("scan2.choose")}</label>
            {pasteHint && <button type="button" onClick={pasteButton} className="btn btn-quiet"><Icon name="paste" className="h-4 w-4" />{t("q.paste.image")}</button>}
          </div>
          {pasteHint && <p className="mt-3 hidden text-xs text-ink-soft sm:block">{t("q.paste.hint")}</p>}
        </div>
      )}
      <input ref={input} id={id} type="file" accept={accept} aria-labelledby={`${id}-label`} {...(capture ? { capture: "environment" } : {})}
        onChange={(e) => take(e.target.files?.[0])} className="sr-only" />
      {bad && <p role="alert" className="mt-2 text-sm font-medium text-danger">{t(bad).replace("{mb}", String(MAX_MB))}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ scan progress */

type Stage = { key: DictKey; done?: (r: AnalysisResult) => string };

function stagesFor(mode: Mode, h: Health | null, live: boolean, t: (k: DictKey) => string): Stage[] {
  const n = (k: DictKey, v: number) => t(k).replace("{n}", String(v));
  const lang = (r: AnalysisResult) => ({ kk: "Қазақша", ru: "Русский", en: "English" } as Record<string, string>)[r.language.detected] ?? t("q.st.lang.unknown");
  const rules: Stage = { key: "q.st.rules", done: (r) => n("q.st.rules.n", r.reasons.filter((x) => x.kind !== "benign").length) };
  const model: Stage = { key: "q.st.model", done: (r) => r.components.ml == null ? t("q.st.model.skip") : t(mlLevelKey(r.components.ml)) };
  const links: Stage = { key: "q.st.links", done: (r) => n("q.st.links.n", r.urls.length) };
  const intel: Stage = { key: "q.st.intel", done: (r) => n("q.st.intel.n", r.threat_matches.length) };
  if (mode === "link") {
    const s: Stage[] = [{ key: "q.st.parse", done: (r) => r.urls[0]?.registrable_domain || r.urls[0]?.host_unicode || "—" },
      { key: "q.st.domain", done: (r) => n("q.st.rules.n", r.urls[0]?.signals.length ?? 0) }];
    if (live && h?.url_live_inspection) s.push({ key: "q.st.live", done: (r) => (r.urls[0]?.live?.ok ? t("q.st.live.ok") : t("q.st.live.no")) });
    return [...s, intel];
  }
  const text: Stage[] = [{ key: "q.st.lang", done: lang }, rules, ...(h?.model ? [model] : []), links, intel];
  if (mode === "image") {
    const pre: Stage[] = [];
    if (h?.ocr_available !== false) pre.push({ key: "q.st.ocr", done: (r) => r.ocr?.words ? n("q.st.ocr.n", r.ocr.words) : t("q.st.ocr.none") });
    pre.push({ key: "q.st.qr", done: (r) => n("q.st.qr.n", r.ocr?.qr?.length ?? 0) });
    return [...pre, ...text];
  }
  return text;
}

export function mlLevelKey(ml: number): DictKey {
  return ml >= 0.7 ? "q.ml.high" : ml >= 0.4 ? "q.ml.mid" : "q.ml.low";
}

/** The analysis steps the server runs. While waiting they pulse; once the answer is in, each one shows what it actually found. */
function ScanStages({ stages, result, busy }: { stages: Stage[]; result: AnalysisResult | null; busy: boolean }) {
  const { t } = useApp();
  if (!busy && !result) return null;
  return (
    <div className="mt-5 rounded-[var(--radius-field)] border border-line bg-paper/70 px-4 py-3" aria-live="polite">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
        {busy ? <span className="pulse-dot" aria-hidden="true" /> : <Icon name="check" className="h-4 w-4 text-brand" />}
        {busy ? t("q.st.running") : t("q.st.done")}
      </p>
      <ol className="divide-y divide-line/70 text-sm">
        {stages.map((s, i) => (
          <li key={s.key} className={`flex items-baseline gap-2.5 py-1.5 ${result ? "reveal" : ""}`} style={result ? { animationDelay: `${i * 70}ms` } : undefined}>
            <span aria-hidden="true" className={`relative top-[1px] h-1.5 w-1.5 shrink-0 rounded-full ${result ? "bg-brand" : "bg-line-strong/60"}`}
              style={busy ? { animation: `pulse 1.2s ease-in-out ${i * 150}ms infinite` } : undefined} />
            <span className="text-ink-soft">{t(s.key)}</span>
            {result && s.done && <span className="ml-auto pl-3 text-right font-medium text-ink">{s.done(result)}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ the scanner */

const MODES: { id: Mode; key: DictKey; icon: IconName }[] = [
  { id: "text", key: "check.mode.text", icon: "message" },
  { id: "link", key: "check.mode.link", icon: "link" },
  { id: "image", key: "q.mode.image", icon: "image" },
];

/** Loose client check: something with a dot and no spaces. The server does the real parsing. */
function looksLikeUrl(v: string) {
  const s = v.trim();
  return s.length > 3 && !/\s/.test(s) && /[^.]\.[^.]/.test(s);
}

export function Scanner({ initialMode = "text", initialText = "", headingLevel = 2, syncUrl = false }: {
  initialMode?: Mode; initialText?: string; headingLevel?: 1 | 2; syncUrl?: boolean;
}) {
  const { t, lang, user } = useApp();
  const health = useApi<Health>("/health");
  const h = health.data;
  const [mode, setModeState] = useState<Mode>(initialMode);
  const [text, setText] = useState(initialText);
  const [conv, setConv] = useState(false);
  const [msgs, setMsgs] = useState<{ text: string; sender: "other" | "me" }[]>([{ text: "", sender: "other" }, { text: "", sender: "me" }]);
  const [url, setUrl] = useState("");
  const [live, setLive] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [channel, setChannel] = useState("other");
  const [save, setSave] = useState(false);
  const [hint, setHint] = useState<DictKey | null>(null);
  const [ranMode, setRanMode] = useState<Mode>(initialMode);
  const { result, setResult, err, setErr, busy, run, resultRef } = useRunner();
  useEffect(() => { if (initialText) setText(initialText); }, [initialText]);

  function setMode(m: Mode) {
    setModeState(m); setHint(null); setErr(null);
    if (syncUrl) {
      const p = m === "text" ? "/app/scanner" : m === "link" ? "/app/scanner/link" : "/app/scanner/screenshot";
      window.history.replaceState(null, "", p);
    }
  }

  async function pasteText() {
    setHint(null);
    try {
      const v = await navigator.clipboard.readText();
      if (v) { setText(v.slice(0, 8000)); setResult(null); }
      document.getElementById("msg")?.focus();
    } catch {
      setHint("scan2.paste.denied");
      document.getElementById("msg")?.focus();
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setHint(null);
    if (mode === "text") {
      if (!conv) {
        if (!text.trim()) { setHint("scan2.empty"); document.getElementById("msg")?.focus(); return; }
        setRanMode("text");
        run(() => api("/analyze/text", { body: { text, lang, channel, save_to_history: save } }));
      } else {
        const m = msgs.filter((x) => x.text.trim());
        if (!m.length) { setHint("scan2.empty"); return; }
        setRanMode("text");
        run(() => api("/analyze/conversation", { body: { messages: m, lang, channel, save_to_history: save } }));
      }
    } else if (mode === "link") {
      if (!looksLikeUrl(url)) { setHint("scan2.url.bad"); document.getElementById("url")?.focus(); return; }
      setRanMode("link");
      run(() => api("/analyze/url", { body: { url: url.trim(), lang, live_url_inspection: live && !!h?.url_live_inspection } }));
    } else {
      if (!file) { setHint("scan2.nofile"); return; }
      const f = new FormData();
      f.append("file", file);
      f.append("lang", lang);
      setRanMode("image");
      run(() => api("/analyze/image", { form: f }));
    }
  }

  function reset() {
    setResult(null); setErr(null); setHint(null);
    if (mode === "text") setText(""); else if (mode === "link") setUrl(""); else setFile(null);
    requestAnimationFrame(() => { document.getElementById("scanner")?.scrollIntoView({ block: "start" }); });
  }

  const channels: [string, string][] = [["other", t("q.channel.any")], ["sms", "SMS"], ["whatsapp", "WhatsApp"], ["telegram", "Telegram"], ["email", "Email"], ["social", "Instagram / TikTok"], ["marketplace", "OLX / Kaspi / Krisha"], ["call", t("ch.call")]];
  const stages = stagesFor(busy ? mode : ranMode, h, live, t);
  const H = headingLevel === 1 ? "h1" : "h2";
  const submitLabel = mode === "link" ? t("check.link.submit") : mode === "image" ? t("check.shot.submit") : t("q.submit");

  return (
    <>
      <section id="scanner" aria-labelledby="scanner-title" className="scroll-mt-24">
        <H id="scanner-title" className="sr-only">{t("nav.scanner")}</H>
        <form onSubmit={submit} noValidate aria-busy={busy}
          className="overflow-hidden rounded-[1.125rem] border border-line bg-felt shadow-[var(--shadow-lift)]">
          {/* mode switch */}
          <div role="tablist" aria-label={t("q.modes")} className="flex gap-0.5 border-b border-line px-1.5 pt-2 sm:gap-1 sm:px-3">
            {MODES.map((m) => {
              const on = mode === m.id;
              return (
                <button key={m.id} type="button" role="tab" aria-selected={on} aria-controls="scan-panel" id={`tab-${m.id}`}
                  onClick={() => setMode(m.id)} disabled={busy}
                  className={`relative flex min-h-12 flex-1 items-center justify-center gap-1.5 px-1.5 text-[0.9rem] font-semibold transition-colors sm:flex-none sm:gap-2 sm:px-4 sm:text-[0.95rem] ${on ? "text-ink" : "text-ink-soft hover:text-ink"}`}>
                  <Icon name={m.icon} className={`h-[1.15rem] w-[1.15rem] ${on ? "text-brand" : ""}`} />{t(m.key)}
                  <span aria-hidden="true" className={`absolute inset-x-2 -bottom-px h-[2px] rounded-full transition-colors ${on ? "bg-brand" : "bg-transparent"}`} />
                </button>
              );
            })}
          </div>

          <div id="scan-panel" role="tabpanel" aria-labelledby={`tab-${mode}`} className="p-4 sm:p-6">
            <div className="scan-surface rounded-[var(--radius-field)]">
              {mode === "text" && (!conv ? (
                <div>
                  <label htmlFor="msg" className="sr-only">{t("check.placeholder")}</label>
                  <textarea id="msg" value={text} disabled={busy}
                    onChange={(e) => { setText(e.target.value); setHint(null); }} maxLength={8000} rows={7}
                    aria-describedby="msg-count" aria-invalid={!!hint && !text.trim()}
                    placeholder={t("q.placeholder")}
                    className="block w-full resize-y rounded-[var(--radius-field)] border-0 bg-paper/70 px-4 py-3.5 text-[1.05rem] leading-relaxed text-ink ring-1 ring-transparent transition-colors placeholder:text-ink-faint focus:bg-felt focus-visible:outline-offset-0 aria-[invalid=true]:ring-danger" />
                </div>
              ) : (
                <ol className="space-y-3">
                  {msgs.map((m, i) => (
                    <li key={i} className={m.sender === "me" ? "pl-8" : "pr-8"}>
                      <div className="mb-1 flex items-center gap-3 text-sm">
                        <select aria-label={`${t("check.mode.conversation")} ${i + 1}`} value={m.sender}
                          onChange={(e) => setMsgs(msgs.map((x, j) => j === i ? { ...x, sender: e.target.value as "me" | "other" } : x))}
                          className="min-h-9 rounded-[8px] border border-line bg-felt px-2">
                          <option value="other">{t("check.conv.them")}</option>
                          <option value="me">{t("check.conv.me")}</option>
                        </select>
                        {msgs.length > 1 && (
                          <button type="button" className="min-h-9 text-ink-soft underline" onClick={() => setMsgs(msgs.filter((_, j) => j !== i))}>{t("check.conv.remove")}</button>
                        )}
                      </div>
                      <textarea aria-label={`${t("check.placeholder")} ${i + 1}`} rows={2} maxLength={4000} value={m.text} disabled={busy}
                        onChange={(e) => setMsgs(msgs.map((x, j) => j === i ? { ...x, text: e.target.value } : x))}
                        className={`field ${m.sender === "me" ? "bg-accent-soft/50" : ""}`} />
                    </li>
                  ))}
                  {msgs.length < 40 && (
                    <li><button type="button" className="btn btn-quiet" onClick={() => setMsgs([...msgs, { text: "", sender: "other" }])}>{t("check.conv.add")}</button></li>
                  )}
                </ol>
              ))}

              {mode === "link" && (
                <div className="space-y-3">
                  <label htmlFor="url" className="sr-only">{t("check.link.label")}</label>
                  <div className="flex items-center gap-3 rounded-[var(--radius-field)] bg-paper/70 px-4 ring-1 ring-transparent focus-within:bg-felt focus-within:ring-2 focus-within:ring-brand">
                    <Icon name="link" className="h-5 w-5 shrink-0 text-ink-faint" />
                    <input id="url" type="text" inputMode="url" autoComplete="off" spellCheck={false} value={url} disabled={busy}
                      onChange={(e) => { setUrl(e.target.value); setHint(null); }} maxLength={2048} aria-invalid={!!hint}
                      aria-describedby="url-warn"
                      className="min-h-16 w-full bg-transparent text-[1.05rem] text-ink outline-none placeholder:text-ink-faint" placeholder={t("q.url.placeholder")} />
                  </div>
                  <p id="url-warn" className="flex items-start gap-2 text-sm text-ink-soft">
                    <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-caution-fill" />{t("scan2.url.warn")}
                  </p>
                  {h?.url_live_inspection && (
                    <label className="flex items-start gap-2.5 text-sm">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" checked={live} onChange={(e) => setLive(e.target.checked)} />
                      <span>{t("check.link.live")}<span className="block text-ink-soft">{t("q.live.note")}</span></span>
                    </label>
                  )}
                </div>
              )}

              {mode === "image" && (
                <div className="space-y-3">
                  <FileField id="shot" label={t("check.shot.label").replace("{mb}", String(MAX_MB))} file={file} pasteHint
                    setFile={(f) => { setFile(f); setResult(null); setHint(null); }} />
                  {h && !h.ocr_available ? (
                    <p className="flex items-start gap-2 rounded-[var(--radius-field)] bg-caution-soft px-3 py-2.5 text-sm text-caution">
                      <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />{t("q.ocr.off")}
                    </p>
                  ) : (
                    <p className="text-sm text-ink-soft">{t("q.image.note")} <Link href="/app/scanner/qr" className="font-medium text-brand underline underline-offset-2">{t("q.image.qr")}</Link></p>
                  )}
                </div>
              )}

              {busy && <><span className="scan-veil" aria-hidden="true" /><span className="scan-line" aria-hidden="true" /></>}
            </div>

            {/* wrong mode? suggest the right one, never switch silently */}
            {!busy && mode === "text" && !conv && looksLikeUrl(text) && (
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-field)] bg-accent-soft px-3 py-2 text-sm">
                <Icon name="link" className="h-4 w-4 text-brand" />{t("q.hint.isurl")}
                <button type="button" className="font-semibold text-brand underline underline-offset-2" onClick={() => { setUrl(text.trim()); setMode("link"); }}>{t("q.hint.tolink")}</button>
              </p>
            )}
            {!busy && mode === "link" && /\s/.test(url.trim()) && url.trim().length > 30 && (
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-field)] bg-accent-soft px-3 py-2 text-sm">
                <Icon name="message" className="h-4 w-4 text-brand" />{t("q.hint.istext")}
                <button type="button" className="font-semibold text-brand underline underline-offset-2" onClick={() => { setText(url.slice(0, 8000)); setMode("text"); }}>{t("q.hint.totext")}</button>
              </p>
            )}

            {/* secondary controls */}
            {mode === "text" && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                {!conv && <p id="msg-count" className="num w-full text-ink-soft sm:w-auto">{text.length.toLocaleString()} / 8 000</p>}
                <div className="-ml-2.5 flex flex-wrap gap-0.5 sm:ml-auto">
                  {!conv && <button type="button" onClick={pasteText} className="btn btn-ghost min-h-10 px-2.5"><Icon name="paste" className="h-4 w-4" />{t("scan2.paste")}</button>}
                  {!conv && <button type="button" onClick={() => { setText(EXAMPLE[lang]); setResult(null); setHint(null); }} className="btn btn-ghost min-h-10 px-2.5"><Icon name="sparkle" className="h-4 w-4" />{t("check.example")}</button>}
                  {!conv && text && <button type="button" onClick={() => { setText(""); setResult(null); setHint(null); }} className="btn btn-ghost min-h-10 px-2.5"><Icon name="close" className="h-4 w-4" />{t("scan2.clear")}</button>}
                </div>
              </div>
            )}
            {mode === "link" && !url && (
              <div className="mt-3 flex justify-end">
                <button type="button" onClick={() => { setUrl(EXAMPLE_URL); setHint(null); }} className="btn btn-ghost min-h-10 px-3 text-sm"><Icon name="sparkle" className="h-4 w-4" />{t("check.example")}</button>
              </div>
            )}

            {mode === "text" && (
              <details className="xp mt-2 text-sm">
                <summary className="inline-flex min-h-10 items-center gap-1.5 rounded-[8px] font-medium text-ink-soft hover:text-ink">
                  <Icon name="chevron" className="chev h-4 w-4" />{t("q.options")}
                </summary>
                <div className="xp-body mt-2 grid gap-4 rounded-[var(--radius-field)] border border-line p-4 sm:grid-cols-2">
                  <div>
                    <p className="lbl">{t("q.input.kind")}</p>
                    <div className="flex flex-wrap gap-4">
                      {([false, true] as const).map((c) => (
                        <label key={String(c)} className="flex min-h-9 items-center gap-1.5">
                          <input type="radio" name="kind" className="h-4 w-4 accent-[var(--color-brand)]" checked={conv === c} onChange={() => setConv(c)} />
                          {t(c ? "check.mode.conversation" : "q.input.single")}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="channel" className="lbl">{t("check.channel")}</label>
                    <select id="channel" value={channel} onChange={(e) => setChannel(e.target.value)} className="field py-2" aria-describedby="channel-note">
                      {channels.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    <p id="channel-note" className="mt-1 text-xs text-ink-soft">{t("scan2.channel.note")}</p>
                  </div>
                </div>
              </details>
            )}

            {mode === "text" && user && (
              <label className="mt-2 flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--color-brand)]" checked={save} onChange={(e) => setSave(e.target.checked)} />
                {t("check.save")}
              </label>
            )}
            {hint && <p role="alert" className="mt-3 text-sm font-medium text-danger">{t(hint)}</p>}

            <div className="mt-5 flex flex-col-reverse gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2 text-sm text-ink-soft sm:max-w-md">
                <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{t("q.privacy")}
              </p>
              <button type="submit" className="btn btn-primary btn-lg w-full shrink-0 sm:w-auto sm:min-w-44" disabled={busy}>
                {busy ? <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Icon name="scan" className="h-5 w-5" />}
                {busy ? t("scan2.busy") : submitLabel}
              </button>
            </div>

            <ScanStages stages={stages} result={result} busy={busy} />
            <ErrorNote text={err} />
          </div>
        </form>
      </section>
      <ResultSlot result={result} resultRef={resultRef} onReset={reset} />
    </>
  );
}

/** Kept for the share target: a scanner opened on shared text. */
export function TextChecker({ initialText = "" }: { initialText?: string }) {
  return <Scanner initialMode="text" initialText={initialText} />;
}

/** Page frame for the scanner routes. */
export function ScannerPage({ children, note }: { children: React.ReactNode; note?: string }) {
  const { t } = useApp();
  return (
    <div className="enter mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      <header className="mb-7 max-w-2xl">
        <h1 className="text-[2rem] font-bold leading-[1.1] sm:text-[2.5rem]">{t("scan2.title")}</h1>
        <p className="mt-3 text-lg text-ink-soft">{note ?? t("scan2.sub")}</p>
      </header>
      {children}
    </div>
  );
}
