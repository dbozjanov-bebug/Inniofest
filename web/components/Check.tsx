"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { DictKey } from "@/lib/dict";
import type { AnalysisResult, Lang } from "@/lib/types";
import { ResultView } from "./ResultView";
import { ErrorNote } from "./ui";

// Fictional example (invented bank, invented domain).
const EXAMPLE: Record<Lang, string> = {
  ru: "Здравствуйте! Служба безопасности Dala Bank. По вашей карте зафиксирована подозрительная операция на 148 000 ₸. Чтобы отменить её, срочно продиктуйте код из СМС или перейдите по ссылке dala-bank-secure.top в течение 10 минут.",
  kk: "Сәлеметсіз бе! Dala Bank қауіпсіздік қызметі. Картаңыз бойынша 148 000 ₸ күдікті операция тіркелді. Оны тоқтату үшін 10 минут ішінде СМС кодын айтыңыз немесе dala-bank-secure.top сілтемесіне өтіңіз.",
  en: "Hello! This is Dala Bank security. A suspicious payment of 148,000 ₸ was made with your card. To cancel it, tell us the SMS code or open dala-bank-secure.top within 10 minutes.",
};

const MODES: { href: string; key: DictKey }[] = [
  { href: "/check", key: "check.mode.text" },
  { href: "/check/screenshot", key: "check.mode.screenshot" },
  { href: "/check/link", key: "check.mode.link" },
  { href: "/check/qr", key: "check.mode.qr" },
];

export function remember(r: AnalysisResult) {
  try { sessionStorage.setItem("qorgan_last", JSON.stringify(r)); } catch { /* storage full or disabled */ }
}

export function ModeTabs() {
  const { t } = useApp();
  const path = usePathname();
  return (
    <nav aria-label={t("nav.check")} className="mb-6 flex flex-wrap gap-1 border-b border-line">
      {MODES.map((m) => {
        const active = path === m.href || (m.href === "/check" && path === "/");
        return (
          <Link key={m.href} href={m.href} aria-current={active ? "page" : undefined}
            className={`-mb-px min-h-11 border-b-[3px] px-3 pt-2.5 text-sm font-medium ${active ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>
            {t(m.key)}
          </Link>
        );
      })}
    </nav>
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
      remember(r);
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
    <div ref={resultRef} tabIndex={-1} aria-label={t("result.title")} className="mt-10 outline-none">
      <ResultView r={result} onReset={onReset} />
    </div>
  );
}

function SaveToggle({ save, setSave }: { save: boolean; setSave: (v: boolean) => void }) {
  const { t, user } = useApp();
  if (!user) return null;
  return (
    <label className="flex items-center gap-2 text-sm text-ink-soft">
      <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" checked={save} onChange={(e) => setSave(e.target.checked)} />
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
  const { result, setResult, err, busy, run, resultRef } = useRunner();
  useEffect(() => { if (initialText) setText(initialText); }, [initialText]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "text") {
      if (!text.trim()) return;
      run(() => api("/analyze/text", { body: { text, lang, channel, save_to_history: save } }));
    } else {
      const m = msgs.filter((x) => x.text.trim());
      if (!m.length) return;
      run(() => api("/analyze/conversation", { body: { messages: m, lang, channel, save_to_history: save } }));
    }
  };
  const channels: [string, string][] = [["other", "—"], ["sms", "SMS"], ["whatsapp", "WhatsApp"], ["telegram", "Telegram"], ["email", "Email"], ["social", "Instagram / TikTok"], ["marketplace", "OLX / Kaspi / Krisha"], ["call", lang === "en" ? "Phone call" : lang === "kk" ? "Қоңырау" : "Звонок"]];

  return (
    <>
      <form onSubmit={submit} className="space-y-4">
        <div role="radiogroup" aria-label={t("check.mode.text")} className="flex gap-4 text-sm">
          {(["text", "conversation"] as const).map((m) => (
            <label key={m} className="flex items-center gap-1.5">
              <input type="radio" name="mode" className="accent-[var(--color-ink)]" checked={mode === m} onChange={() => setMode(m)} />
              {t(m === "text" ? "check.mode.text" : "check.mode.conversation")}
            </label>
          ))}
        </div>
        {mode === "text" ? (
          <div>
            <label htmlFor="msg" className="sr-only">{t("check.placeholder")}</label>
            <textarea id="msg" value={text} onChange={(e) => setText(e.target.value)} maxLength={8000} rows={7}
              placeholder={t("check.placeholder")} className="field resize-y font-serif text-[1.1rem] leading-relaxed" />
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
                    className={`field font-serif ${m.sender === "me" ? "bg-paper" : ""}`} />
                </div>
              </li>
            ))}
            {msgs.length < 40 && (
              <li><button type="button" className="btn btn-quiet" onClick={() => setMsgs([...msgs, { text: "", sender: "other" }])}>{t("check.conv.add")}</button></li>
            )}
          </ol>
        )}
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="channel" className="lbl">{t("check.channel")}</label>
            <select id="channel" value={channel} onChange={(e) => setChannel(e.target.value)} className="field w-auto py-2">
              {channels.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <SaveToggle save={save} setSave={setSave} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary min-w-44" disabled={busy}>{busy ? t("check.checking") : t("check.submit")}</button>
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

export function FileField({ id, label, file, setFile, accept = "image/png,image/jpeg,image/webp", capture }: {
  id: string; label: string; file: File | null; setFile: (f: File | null) => void; accept?: string; capture?: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div>
      <label htmlFor={id} className="lbl">{label}</label>
      <input id={id} type="file" accept={accept} {...(capture ? { capture: "environment" } : {})}
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="block w-full text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-[var(--radius-field)] file:border-0 file:bg-ink file:px-4 file:font-semibold file:text-felt" />
      {preview && <img src={preview} alt="" className="mt-3 max-h-72 rounded-[var(--radius-field)] border border-line object-contain" />}
    </div>
  );
}
