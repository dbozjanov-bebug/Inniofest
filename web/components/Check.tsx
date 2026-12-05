"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { AnalysisResult, Lang } from "@/lib/types";
import { Icon, type IconName } from "./Icon";
import { ResultView } from "./ResultView";
import { ErrorNote } from "./ui";

// Fictional example (invented bank, invented domain).
const EXAMPLE: Record<Lang, string> = {
  ru: "Здравствуйте! Служба безопасности Dala Bank. По вашей карте зафиксирована подозрительная операция на 148 000 ₸. Чтобы отменить её, срочно продиктуйте код из СМС или перейдите по ссылке dala-bank-secure.top в течение 10 минут.",
  kk: "Сәлеметсіз бе! Dala Bank қауіпсіздік қызметі. Картаңыз бойынша 148 000 ₸ күдікті операция тіркелді. Оны тоқтату үшін 10 минут ішінде СМС кодын айтыңыз немесе dala-bank-secure.top сілтемесіне өтіңіз.",
  en: "Hello! This is Dala Bank security. A suspicious payment of 148,000 ₸ was made with your card. To cancel it, tell us the SMS code or open dala-bank-secure.top within 10 minutes.",
};

const MODES: { href: string; key: DictKey; icon: IconName }[] = [
  { href: "/app/scanner", key: "check.mode.text", icon: "message" },
  { href: "/app/scanner/screenshot", key: "check.mode.screenshot", icon: "image" },
  { href: "/app/scanner/link", key: "check.mode.link", icon: "link" },
  { href: "/app/scanner/qr", key: "check.mode.qr", icon: "qr" },
];

export function ModeTabs() {
  const { t } = useApp();
  const path = usePathname();
  return (
    <nav aria-label={t("nav.scanner")} className="mb-5">
      <div className="grid grid-cols-2 gap-1 rounded-[var(--radius-field)] bg-felt p-1 ring-1 ring-line sm:inline-flex">
        {MODES.map((m) => {
          const active = path === m.href || (m.href === "/app/scanner" && path === "/share");
          return (
            <Link key={m.href} href={m.href} aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[8px] px-4 text-sm font-semibold sm:flex-none ${active ? "bg-brand text-white" : "text-ink-soft hover:bg-paper hover:text-ink"}`}>
              <Icon name={m.icon} className="h-4 w-4" />{t(m.key)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** The scanner workspace: one focused card per input type, result underneath. */
export function ScannerPage({ children, note }: { children: React.ReactNode; note?: string }) {
  const { t } = useApp();
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-7 lg:px-10 lg:py-10">
      <header className="mb-6">
        <h1 className="flex items-center gap-3 text-[1.75rem] font-bold text-brand lg:text-3xl">
          <span className="grid h-10 w-10 place-items-center rounded-[var(--radius-field)] bg-brand text-mint"><Icon name="scan" /></span>
          {t("scan2.title")}
        </h1>
        <p className="mt-2 text-ink-soft">{t("scan2.sub")}</p>
      </header>
      <ModeTabs />
      {note && <p className="mb-4 flex items-start gap-2 text-sm text-ink-soft"><Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-brand-2" />{note}</p>}
      {children}
    </div>
  );
}

export function useRunner() {
  const { t } = useApp();
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  async function run(fn: () => Promise<AnalysisResult>) {
    setBusy(true);
    setErr(null);
    try {
      const r = await fn();
      setResult(r);
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (e) {
      setErr(errText(t, e instanceof ApiError ? e.code : "generic"));
    } finally {
      setBusy(false);
    }
  }
  return { result, setResult, err, busy, run, resultRef };
}

export function ResultSlot({ result, onReset, resultRef }: { result: AnalysisResult | null; onReset: () => void; resultRef: React.RefObject<HTMLDivElement | null> }) {
  const { t } = useApp();
  if (!result) return null;
  return (
    <div ref={resultRef} tabIndex={-1} aria-label={t("result.title")} className="mt-8 scroll-mt-20 outline-none">
      <ResultView r={result} onReset={onReset} />
    </div>
  );
}

function SaveToggle({ save, setSave }: { save: boolean; setSave: (v: boolean) => void }) {
  const { t, user } = useApp();
  if (!user) return null;
  return (
    <label className="flex items-center gap-2 text-sm text-ink-soft">
      <input type="checkbox" className="h-4 w-4 accent-[var(--color-brand)]" checked={save} onChange={(e) => setSave(e.target.checked)} />
      {t("check.save")}
    </label>
  );
}

export function TextChecker({ initialText = "" }: { initialText?: string }) {
  const { t, lang } = useApp();
  const [mode, setMode] = useState<"text" | "conversation">("text");
  const [text, setText] = useState(initialText);
  const [msgs, setMsgs] = useState<{ text: string; sender: "other" | "me" }[]>([{ text: "", sender: "other" }, { text: "", sender: "me" }]);
  const [channel, setChannel] = useState("other");
  const [save, setSave] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const { result, setResult, err, busy, run, resultRef } = useRunner();
  useEffect(() => { if (initialText) setText(initialText); }, [initialText]);

  async function paste() {
    setHint(null);
    try {
      const v = await navigator.clipboard.readText();
      if (v) { setText(v.slice(0, 8000)); setResult(null); }
    } catch {
      setHint(t("scan2.paste.denied"));
      document.getElementById("msg")?.focus();
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setHint(null);
    if (mode === "text") {
      if (!text.trim()) { setHint(t("scan2.empty")); document.getElementById("msg")?.focus(); return; }
      run(() => api("/analyze/text", { body: { text, lang, channel, save_to_history: save } }));
    } else {
      const m = msgs.filter((x) => x.text.trim());
      if (!m.length) { setHint(t("scan2.empty")); return; }
      run(() => api("/analyze/conversation", { body: { messages: m, lang, channel, save_to_history: save } }));
    }
  };
  const channels: [string, string][] = [["other", "—"], ["sms", "SMS"], ["whatsapp", "WhatsApp"], ["telegram", "Telegram"], ["email", "Email"], ["social", "Instagram / TikTok"], ["marketplace", "OLX / Kaspi / Krisha"], ["call", lang === "en" ? "Phone call" : lang === "kk" ? "Қоңырау" : "Звонок"]];

  return (
    <>
      <form onSubmit={submit} className="sheet space-y-5 p-5 lg:p-7" aria-busy={busy}>
        <div role="radiogroup" aria-label={t("check.mode.text")} className="flex gap-4 text-sm">
          {(["text", "conversation"] as const).map((m) => (
            <label key={m} className="flex items-center gap-1.5">
              <input type="radio" name="mode" className="h-4 w-4 accent-[var(--color-brand)]" checked={mode === m} onChange={() => setMode(m)} />
              {t(m === "text" ? "check.mode.text" : "check.mode.conversation")}
            </label>
          ))}
        </div>
        {mode === "text" ? (
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="msg" className="lbl mb-0">{t("check.placeholder")}</label>
              <div className="flex gap-1">
                <button type="button" onClick={paste} className="btn btn-ghost min-h-9 px-3"><Icon name="paste" className="h-4 w-4" />{t("scan2.paste")}</button>
                <button type="button" onClick={() => { setText(""); setResult(null); setHint(null); }} disabled={!text} className="btn btn-ghost min-h-9 px-3"><Icon name="close" className="h-4 w-4" />{t("scan2.clear")}</button>
              </div>
            </div>
            <textarea id="msg" value={text} onChange={(e) => { setText(e.target.value); setHint(null); }} maxLength={8000} rows={8}
              aria-describedby="msg-count" aria-invalid={!!hint && !text.trim()}
              placeholder={t("check.placeholder")} className="field resize-y text-[1.05rem] leading-relaxed" />
            <p id="msg-count" className="num mt-1 text-right text-xs text-ink-faint">{text.length.toLocaleString()} / 8 000 {t("scan2.chars")}</p>
          </div>
        ) : (
          <ol className="space-y-3">
            {msgs.map((m, i) => (
              <li key={i} className={`flex gap-2 ${m.sender === "me" ? "pl-8" : "pr-8"}`}>
                <div className="flex-1">
                  <div className="mb-1 flex items-center gap-3 text-sm">
                    <select aria-label={`${t("check.mode.conversation")} ${i + 1}`} value={m.sender}
                      onChange={(e) => setMsgs(msgs.map((x, j) => j === i ? { ...x, sender: e.target.value as "me" | "other" } : x))}
                      className="rounded border border-line bg-felt px-2 py-1">
                      <option value="other">{t("check.conv.them")}</option>
                      <option value="me">{t("check.conv.me")}</option>
                    </select>
                    {msgs.length > 1 && (
                      <button type="button" className="text-ink-soft underline" onClick={() => setMsgs(msgs.filter((_, j) => j !== i))}>{t("check.conv.remove")}</button>
                    )}
                  </div>
                  <textarea aria-label={`${t("check.placeholder")} ${i + 1}`} rows={2} maxLength={4000} value={m.text}
                    onChange={(e) => setMsgs(msgs.map((x, j) => j === i ? { ...x, text: e.target.value } : x))}
                    className={`field ${m.sender === "me" ? "bg-paper" : ""}`} />
                </div>
              </li>
            ))}
            {msgs.length < 40 && (
              <li><button type="button" className="btn btn-quiet" onClick={() => setMsgs([...msgs, { text: "", sender: "other" }])}>{t("check.conv.add")}</button></li>
            )}
          </ol>
        )}
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div>
            <label htmlFor="channel" className="lbl">{t("check.channel")}</label>
            <select id="channel" value={channel} onChange={(e) => setChannel(e.target.value)} className="field w-auto py-2" aria-describedby="channel-note">
              {channels.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <SaveToggle save={save} setSave={setSave} />
        </div>
        <p id="channel-note" className="-mt-2 text-xs text-ink-faint">{t("scan2.channel.note")}</p>
        {hint && <p role="alert" className="text-sm font-medium text-danger">{hint}</p>}
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <button type="submit" className="btn btn-primary btn-lg min-w-52" disabled={busy}>
            {busy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {busy ? t("scan2.busy") : t("check.submit")}
          </button>
          {mode === "text" && (
            <button type="button" className="btn btn-quiet" onClick={() => { setText(EXAMPLE[lang]); setResult(null); }}>{t("check.example")}</button>
          )}
        </div>
        <p className="text-sm text-ink-faint prose-measure">{t("check.never")}</p>
        <ErrorNote text={err} />
      </form>
      <ResultSlot result={result} resultRef={resultRef} onReset={() => { setResult(null); setText(""); }} />
    </>
  );
}

const TYPES = ["image/png", "image/jpeg", "image/webp"];
/** Upload limit. The API accepts 8 MB; hosted front ends may set a lower one (Vercel caps request bodies). */
export const MAX_MB = Number(process.env.NEXT_PUBLIC_QORGAN_MAX_UPLOAD_MB) || 8;
const MAX = MAX_MB * 1024 * 1024;

export function FileField({ id, label, file, setFile, accept = TYPES.join(","), capture }: {
  id: string; label: string; file: File | null; setFile: (f: File | null) => void; accept?: string; capture?: boolean;
}) {
  const { t } = useApp();
  const [preview, setPreview] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  function take(f: File | null | undefined) {
    setBad(null);
    if (!f) return;
    if (!TYPES.includes(f.type)) { setBad(t("scan2.badtype")); return; }
    if (f.size > MAX) { setBad(t("scan2.toobig").replace("{mb}", String(MAX_MB))); return; }
    setFile(f);
  }
  return (
    <div>
      <p id={`${id}-label`} className="lbl">{label}</p>
      {file && preview ? (
        <div className="flex flex-wrap items-start gap-4 rounded-[var(--radius-field)] border border-line bg-paper p-3">
          <img src={preview} alt="" className="max-h-64 max-w-full rounded-[8px] border border-line object-contain" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium">{file.name}</p>
            <p className="text-ink-faint">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
            <button type="button" className="btn btn-quiet mt-3 min-h-9" onClick={() => { setFile(null); if (input.current) input.current.value = ""; }}>
              <Icon name="close" className="h-4 w-4" />{t("scan2.remove")}
            </button>
          </div>
        </div>
      ) : (
        <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files?.[0]); }}
          className={`flex flex-col items-center rounded-[var(--radius-sheet)] border-2 border-dashed px-6 py-10 text-center transition-colors ${over ? "border-brand bg-accent-soft" : "border-line-strong/50 bg-paper"}`}>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-felt text-brand ring-1 ring-line"><Icon name="upload" /></span>
          <p className="mt-3 font-medium">{t("scan2.drop")}</p>
          <p className="mt-1 text-sm text-ink-faint">{t("scan2.formats").replace("{mb}", String(MAX_MB))}</p>
          <label htmlFor={id} className="btn btn-primary mt-4 cursor-pointer">{t("scan2.choose")}</label>
        </div>
      )}
      <input ref={input} id={id} type="file" accept={accept} aria-labelledby={`${id}-label`} {...(capture ? { capture: "environment" } : {})}
        onChange={(e) => take(e.target.files?.[0])} className="sr-only" />
      {bad && <p role="alert" className="mt-2 text-sm font-medium text-danger">{bad}</p>}
    </div>
  );
}
