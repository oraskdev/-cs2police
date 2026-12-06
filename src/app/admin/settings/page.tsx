import Link from "next/link";
import { Suspense } from "react";
import { adminPage } from "@/lib/admin";
import { can } from "@/lib/rbac";
import { integrationStatus } from "@/lib/env";
import { SETTING_GROUPS, settingsView } from "@/lib/admin/ops";
import { probeOwn } from "@/lib/admin/analytics";
import { Card, PageHead } from "@/components/admin/ui";
import { SettingEditor } from "@/components/admin/ops/SettingEditor";

export const metadata = { title: "Settings & flags" };

const LEGAL_PAGES = [
  { path: "/privacy", name: "Privacy policy" },
  { path: "/terms", name: "Terms of service" },
  { path: "/disclaimer", name: "Disclaimer" },
  { path: "/refund-policy", name: "Refund policy" },
  { path: "/acceptable-use", name: "Acceptable use policy" },
  { path: "/security", name: "Security" },
];

async function LegalPages({ updated }: { updated: string }) {
  const probes = await Promise.all(LEGAL_PAGES.map((p) => probeOwn(p.path, false, 3000)));
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">Legal documents</caption>
        <thead><tr><th scope="col">Document</th><th scope="col">Path</th><th scope="col">Self-check</th><th scope="col">legal.updated</th></tr></thead>
        <tbody>
          {LEGAL_PAGES.map((p, i) => (
            <tr key={p.path}>
              <td className="font-semibold">{p.name}</td>
              <td className="mono"><a className="text-blue-2 underline" href={p.path} target="_blank" rel="noopener">{p.path}</a></td>
              <td>{probes[i].ok ? <span className="badge badge-ok">HTTP {probes[i].status}</span> : <span className="badge badge-danger">{probes[i].status ? `HTTP ${probes[i].status}` : probes[i].error ?? "no response"}</span>}</td>
              <td className="mono">{updated}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function SettingsPage() {
  const { user } = await adminPage("settings.read");
  const canWrite = can(user.role, "settings.write");
  const rows = await settingsView();
  const integ = integrationStatus();
  const legalUpdated = String(rows.find((r) => r.key === "legal.updated")?.value ?? "");
  return (
    <>
      <PageHead title="Settings & flags" lead="Typed, validated and audited. Every change records who changed what, with the value before and after." />
      {canWrite
        ? <p className="mb-4 rounded-xl border border-line-2 bg-ink-2 p-3 text-sm text-mute">You are the OWNER: saving asks for your authenticator code if you have not confirmed it in the last 10 minutes.</p>
        : <p className="mb-4 rounded-xl border border-[#7a5b10] bg-[rgba(251,191,36,.08)] p-3 text-sm text-[#fde68a]" role="status">Read-only: only the OWNER can change settings. The controls below are disabled for your role.</p>}

      <nav aria-label="Setting groups" className="mb-4 flex flex-wrap gap-2">
        {SETTING_GROUPS.map((g) => <a key={g.id} className="btn btn-ghost btn-sm" href={`#${g.id}`}>{g.title}</a>)}
        <a className="btn btn-ghost btn-sm" href="#integrations">Integrations</a>
      </nav>

      <div className="grid gap-4">
        {SETTING_GROUPS.map((g) => {
          const items = rows.filter((r) => r.group === g.id);
          if (!items.length) return null;
          return (
            <div key={g.id} id={g.id} className="scroll-mt-20">
              <Card title={g.title}>
                <p className="text-sm text-mute">{g.lead}</p>
                {g.id === "managed" ? items.map((s) => (
                  <div key={s.key} className="mt-3">
                    <p className="font-semibold">{s.label} <span className="mono text-xs text-dim">{s.key}</span></p>
                    <p className="text-sm text-mute">{s.help}</p>
                    <pre className="mono mt-2 max-h-60 overflow-auto rounded-lg border border-line bg-ink p-3 text-xs text-mute">{JSON.stringify(s.value, null, 2)}</pre>
                    {s.managedAt && <Link className="btn btn-ghost btn-sm mt-2" href={s.managedAt}>Manage in {s.managedAt}</Link>}
                  </div>
                )) : (
                  <div className="mt-1">
                    {items.map((s) => <SettingEditor key={`${s.key}:${JSON.stringify(s.value)}:${s.overridden}`} canWrite={canWrite} s={{ key: s.key, label: s.label, help: s.help, editor: s.editor, unit: s.unit, min: s.min, max: s.max, secretish: s.secretish, isSet: s.isSet, value: s.value, default: s.default, overridden: s.overridden, updatedAt: s.updatedAt ? s.updatedAt.toISOString() : null }} />)}
                  </div>
                )}
                {g.id === "legal" && (
                  <div className="mt-4">
                    <h3 className="mb-2 text-sm font-semibold">Legal documents</h3>
                    <Suspense fallback={<p className="text-sm text-mute" role="status">Checking legal pages…</p>}><LegalPages updated={legalUpdated} /></Suspense>
                    <p className="mt-2 text-xs text-dim">The documents themselves are part of the codebase and change through a reviewed deployment. Update this date whenever their text changes.</p>
                  </div>
                )}
                {g.id === "commerce" && <p className="mt-3 text-xs text-dim">The payment provider credentials are environment secrets and are never shown here — see the masked integration status below. Live checkout is controlled by the “Premium checkout” flag.</p>}
              </Card>
            </div>
          );
        })}

        <div id="integrations" className="scroll-mt-20">
          <Card title="Integration status (masked)" actions={<Link className="text-xs font-semibold text-blue-2" href="/admin/system">Rotation instructions →</Link>}>
            <ul className="flex flex-wrap gap-2">{Object.entries(integ).map(([k, v]) => <li key={k}><span className={`badge ${v === "configured" ? "badge-ok" : ""}`}><span className="mono normal-case">{k}</span>: {v}</span></li>)}</ul>
            <p className="mt-3 text-xs text-dim">Secrets live in the hosting provider’s environment configuration, not in settings. This page only knows whether each one is configured — values are never rendered.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
