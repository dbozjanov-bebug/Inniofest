"use client";

import { useState } from "react";
import * as T from "@/components/admin/tabs";
import { ErrorNote, Loading, NeedSignIn, Page } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useApi } from "@/lib/useApi";

const TABS: { id: string; label: string; perm: string }[] = [
  { id: "overview", label: "Overview", perm: "analytics:view" },
  { id: "reports", label: "Reports", perm: "reports:moderate" },
  { id: "feedback", label: "FP / FN review", perm: "feedback:review" },
  { id: "threats", label: "Threat intel", perm: "threats:write" },
  { id: "contacts", label: "Official contacts", perm: "contacts:write" },
  { id: "content", label: "Lessons & scenarios", perm: "content:write" },
  { id: "models", label: "Model monitoring", perm: "models:view" },
  { id: "dataset", label: "Dataset", perm: "dataset:annotate" },
  { id: "language", label: "Language quality", perm: "analytics:view" },
  { id: "users", label: "Users & roles", perm: "users:manage" },
  { id: "audit", label: "Audit log", perm: "audit:view" },
  { id: "security", label: "Security", perm: "security:view" },
];

export default function Admin() {
  const { user, userLoaded } = useApp();
  const staff = !!user && user.role !== "user";
  const ov = useApi<{ permissions: string[] }>(staff ? "/admin/overview" : null);
  const perms = new Set(ov.data?.permissions ?? []);
  const tabs = TABS.filter((t) => perms.has(t.perm));
  const [tab, setTab] = useState<string | null>(null);
  const active = tab ?? tabs[0]?.id;

  if (!userLoaded) return <Page title="Admin"><Loading /></Page>;
  if (!user) return <Page title="Admin"><NeedSignIn /></Page>;
  if (!staff) return <Page title="Admin"><p>You don’t have access to the admin area.</p></Page>;
  if (ov.error) return <Page title="Admin"><ErrorNote text={`Could not load the admin area (${ov.error}).`} /></Page>;
  if (!ov.data) return <Page title="Admin"><Loading /></Page>;

  return (
    <Page title="Admin" lede={`Signed in as ${user.email} (${user.role}). Every change is written to the audit log. Admin tools are in English.`} wide>
      <div role="tablist" aria-label="Admin sections" className="mb-8 flex flex-wrap gap-1 border-b border-line">
        {tabs.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={active === t.id} onClick={() => setTab(t.id)}
            className={`-mb-px min-h-11 border-b-[3px] px-3 text-sm font-medium ${active === t.id ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel">
        {active === "overview" && <T.Overview />}
        {active === "reports" && <T.Reports canPromote={perms.has("threats:write")} />}
        {active === "feedback" && <T.Feedback />}
        {active === "threats" && <T.Threats />}
        {active === "contacts" && <T.Contacts />}
        {active === "content" && <T.Content />}
        {active === "models" && <T.Models />}
        {active === "dataset" && <T.Dataset canManage={perms.has("dataset:manage")} />}
        {active === "language" && <T.Language />}
        {active === "users" && <T.Users />}
        {active === "audit" && <T.Audit />}
        {active === "security" && <T.Security />}
      </div>
    </Page>
  );
}
