"use client";

import { useState } from "react";
import { Choice } from "@/components/Choice";
import { ErrorNote, Loading, NeedSignIn, Note, Page } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errText, useApp } from "@/lib/app-context";
import type { L10n, Option } from "@/lib/types";
import { useApi } from "@/lib/useApi";

type Item = { review_key: string; competency: string; context?: L10n; prompt: L10n; options: Option[] };
type Graded = { correct: boolean; correct_option: string; explanation?: L10n; interval_days: number };

function ReviewItem({ it }: { it: Item }) {
  const { t, pick } = useApp();
  const [c, setC] = useState<string | null>(null);
  const [g, setG] = useState<Graded | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [t0] = useState(() => Date.now());
  return (
    <li className="sheet p-5">
      {it.context && <blockquote className="mb-3 font-serif text-[1.08rem]">{pick(it.context)}</blockquote>}
      <p className="mb-3 font-medium">{pick(it.prompt)}</p>
      <Choice name={it.review_key} legend={pick(it.prompt)} options={it.options} value={c} onChange={setC} correct={g?.correct_option} disabled={!!g} />
      {!g ? (
        <button type="button" className="btn btn-primary mt-4" disabled={!c} onClick={async () => {
          try { setG(await api<Graded>("/academy/reviews", { body: { review_key: it.review_key, choice: c, response_ms: Date.now() - t0 } })); }
          catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : "generic")); }
        }}>{t("lesson.confirm")}</button>
      ) : (
        <div role="status" className="mt-4">
          <p className={`font-bold ${g.correct ? "text-clear" : "text-danger"}`}>{t(g.correct ? "lesson.correct" : "lesson.incorrect")}</p>
          {g.explanation && <p className="mt-1">{pick(g.explanation)}</p>}
          <p className="mt-1 text-sm text-ink-soft">{t("rev.next")} {g.interval_days} {t("rev.days")}</p>
        </div>
      )}
      <ErrorNote text={err} />
    </li>
  );
}

export default function Review() {
  const { t, user, userLoaded } = useApp();
  const { data } = useApi<{ items: Item[] }>(user ? "/academy/reviews" : null);
  return (
    <Page title={t("rev.title")} lede={t("rev.lede")}>
      {!userLoaded ? <Loading /> : !user ? <NeedSignIn /> : !data ? <Loading /> : data.items.length === 0 ? <Note>{t("rev.empty")}</Note> : (
        <ol className="space-y-5">{data.items.map((it) => <ReviewItem key={it.review_key} it={it} />)}</ol>
      )}
    </Page>
  );
}
