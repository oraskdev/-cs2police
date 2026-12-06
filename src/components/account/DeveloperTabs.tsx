import Link from "next/link";
import type { ReactNode } from "react";
import { getTool } from "@/tools/registry";
import { EMBEDDABLE_TOOLS, embedHeight } from "@/tools/embeddable";
import { WIDGET_MAX_PER_USER, hostLabel, listWidgets } from "@/lib/widgets";
import { embedPath, iframeSnippet, scriptSnippet } from "@/lib/widget-snippets";
import { API_KEY_MAX_PER_USER, listApiKeys } from "@/lib/apikeys";
import { API_V1_LIMIT_PER_DAY, API_V1_LIMIT_PER_MIN } from "@/lib/api-v1/core";
import { Notice } from "@/components/ui";
import { ApiButton } from "./AccountClient";
import { ApiKeyCreateForm, PreviewFrame, Snippet, WidgetCreateForm, WidgetEditForm } from "./WidgetsClient";

const fmtD = (d: Date | string) => new Date(d).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const fmtDT = (d: Date | string) => new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
const n = (v: number) => v.toLocaleString("en-US");

function Section({ id, title, lead, children }: { id: string; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby={id}>
      <div className="min-w-0"><h2 id={id} className="text-xl font-bold">{title}</h2>{lead && <p className="mt-1 text-sm text-mute">{lead}</p>}</div>
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}
const Empty = ({ children }: { children: ReactNode }) => <div className="rounded-xl border border-dashed border-line-2 p-5 text-center text-sm text-mute">{children}</div>;

/** Dashboard → Widgets: create, snippets, live preview, real 30-day load counts, rename, delete. */
export async function WidgetsTab({ userId }: { userId: string }) {
  const widgets = await listWidgets(userId);
  const tools = EMBEDDABLE_TOOLS.map((t) => getTool(t.slug)).filter((t) => t && t.status === "live").map((t) => ({ slug: t!.slug, name: t!.name }));
  return (
    <>
      <Section id="wg-new" title="Create a widget" lead={<>Put a CS2Police tool on your own site for free. Each widget gets its own snippet and its own load count. Terms and the full tool gallery are on the <Link className="text-blue-2 underline underline-offset-2" href="/widgets">widgets page</Link>.</>}>
        <WidgetCreateForm tools={tools} remaining={WIDGET_MAX_PER_USER - widgets.length} />
        <p className="hint">{widgets.length} of {WIDGET_MAX_PER_USER} widgets used. The “Powered by CS2Police” link inside the widget must stay visible.</p>
      </Section>

      <Section id="wg-list" title="Your widgets" lead="Load counts are per day (UTC) and per referring site, for the last 30 days. We count page loads of the widget, not people: no cookies and no visitor identifiers are stored.">
        {widgets.length === 0 ? <Empty>You have not created a widget yet.</Empty> : (
          <ul className="grid min-w-0 gap-4">
            {widgets.map((w) => {
              const height = embedHeight(w.toolSlug);
              const hosts = w.stats.hosts.slice(0, 5);
              return (
                <li key={w.publicId} className="min-w-0 rounded-xl border border-line p-3 sm:p-4">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="display break-words text-base font-semibold text-silver">{w.name}{w.disabledAt && <span className="badge badge-danger ml-2">Disabled</span>}</h3>
                      <p className="mt-0.5 text-sm text-mute"><Link className="text-blue-2 underline underline-offset-2" href={`/${w.toolSlug}`}>{w.toolName}</Link> · <span className="mono">{w.publicId}</span> · created {fmtD(w.createdAt)}</p>
                      <p className="text-sm text-mute">Domain: {w.siteDomain ? <span className="mono break-all text-silver">{w.siteDomain}</span> : "not set"}</p>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-start gap-2">
                      <WidgetEditForm publicId={w.publicId} name={w.name} siteDomain={w.siteDomain} />
                      <ApiButton url={`/api/account/widgets/${w.publicId}`} method="DELETE" label="Delete" confirm={`Delete “${w.name}”? Any page still using its snippet will show a link to the tool instead of the tool, and its load counts are removed.`} confirmLabel="Delete widget" fail="Could not delete that widget." />
                    </div>
                  </div>

                  {w.disabledAt && <div className="mt-3"><Notice tone="warn" title="This widget was disabled by CS2Police">{w.disabledReason ? `Reason: ${w.disabledReason}. ` : ""}Pages using it show a link to the tool instead of the tool. If you think this is a mistake, use the <Link className="underline" href="/contact">contact form</Link>.</Notice></div>}

                  <div className="mt-3 rounded-xl border border-line bg-[rgba(15,24,38,.6)] p-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-dim">Loads, last 30 days</p>
                    {w.stats.total === 0 ? <p className="mt-1 text-sm text-mute">No loads yet.</p> : (
                      <>
                        <p className="mono mt-1 text-2xl font-bold text-silver">{n(w.stats.total)}</p>
                        <ul className="mt-2 grid gap-1 text-sm">
                          {hosts.map((h) => <li key={h.host || "(unknown)"} className="flex min-w-0 items-baseline justify-between gap-3"><span className="min-w-0 break-all text-mute">{hostLabel(h.host)}</span><span className="mono shrink-0 text-silver">{n(h.loads)}</span></li>)}
                        </ul>
                        {w.stats.hosts.length > hosts.length && <p className="hint">And {w.stats.hosts.length - hosts.length} more referring {w.stats.hosts.length - hosts.length === 1 ? "host" : "hosts"}.</p>}
                        {w.stats.lastDay && <p className="hint">Most recent load: {fmtD(w.stats.lastDay)}.</p>}
                      </>
                    )}
                  </div>

                  <div className="mt-3 grid min-w-0 gap-3">
                    <Snippet label="Auto-resizing snippet (recommended)" code={scriptSnippet({ slug: w.toolSlug, publicId: w.publicId })} />
                    <Snippet label="Plain iframe (no script)" code={iframeSnippet({ slug: w.toolSlug, name: w.toolName, height, publicId: w.publicId })} />
                    <PreviewFrame src={embedPath(w.toolSlug, w.publicId)} title={`${w.toolName} preview`} height={height} />
                    <p className="hint !mt-0">The preview is the real widget. Loads from cs2police.com itself are not counted.</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </>
  );
}

/** Dashboard → API keys: create (shown once), list by prefix, revoke. */
export async function ApiKeysTab({ userId }: { userId: string }) {
  const keys = await listApiKeys(userId);
  const active = keys.filter((k) => !k.revokedAt);
  return (
    <>
      <Section id="ak-uses" title="What the API does" lead="A key lets your own code ask CS2Police for answers as JSON. It is for developers; if you only want a tool on your page, use the Widgets tab instead, no key needed.">
        <ul className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-2">
          {([
            ["Convert any SteamID", "Turn a profile ID into SteamID64, SteamID2, SteamID3 and the profile link, for a bot command or a sign-up form.", "/api/v1/steamid?input=76561198000100001"],
            ["Convert sensitivity between games", "Give a player their CS2 sensitivity from Valorant, Apex and other games on your settings page.", "/api/v1/sensitivity/convert?from=valorant&to=cs2&sens=0.4&dpi=800"],
            ["Calculate eDPI and cm/360", "Show a team roster’s effective sensitivity from DPI and in-game sens.", "/api/v1/edpi?dpi=800&sens=1.5"],
            ["Look up console commands", "Search the verified CS2 command reference from a Discord bot or a wiki.", "/api/v1/commands?q=crosshair%20gap&limit=2"],
          ] as const).map(([t, d, ex]) => (
            <li key={t} className="min-w-0 rounded-xl border border-line p-3">
              <p className="font-semibold text-silver">{t}</p>
              <p className="mt-1 text-sm text-mute">{d}</p>
              <p className="mono mt-2 break-all text-xs text-dim">GET {ex}</p>
            </li>
          ))}
        </ul>
        <p className="hint">The API does not look up players’ bans or inventories and cannot file reports. Full reference with responses: <Link className="text-blue-2 underline underline-offset-2" href="/developers">developer API documentation</Link>.</p>
      </Section>
      <Section id="ak-new" title="Create an API key" lead={<>Keys are for the free, read-only <Link className="text-blue-2 underline underline-offset-2" href="/developers">CS2Police developer API</Link>. Each key allows {API_V1_LIMIT_PER_MIN} requests per minute and {n(API_V1_LIMIT_PER_DAY)} per day (UTC).</>}>
        <ApiKeyCreateForm remaining={API_KEY_MAX_PER_USER - active.length} />
        <p className="hint">{active.length} of {API_KEY_MAX_PER_USER} active keys. Treat a key like a password: keep it on your server, not in public page source.</p>
      </Section>
      <Section id="ak-list" title="Your API keys" lead="Only the first characters of each key are kept for display. The key itself is stored as a one-way hash.">
        {keys.length === 0 ? <Empty>You have not created an API key yet.</Empty> : (
          <ul className="grid min-w-0 gap-2">
            {keys.map((k) => (
              <li key={k.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
                <div className="min-w-0 text-sm">
                  <p className="break-words font-semibold text-silver">{k.name}{k.revokedAt ? <span className="badge badge-danger ml-2">Revoked</span> : <span className="badge badge-ok ml-2">Active</span>}</p>
                  <p className="text-mute"><span className="mono break-all">{k.prefix}…</span> · created {fmtD(k.createdAt)} · {k.lastUsedAt ? `last used ${fmtDT(k.lastUsedAt)}` : "never used"}</p>
                  <p className="text-mute">{n(k.requestsToday)} {k.requestsToday === 1 ? "request" : "requests"} today (UTC) · {n(k.requestsTotal)} in total</p>
                  {k.revokedAt && <p className="text-mute">Revoked {fmtDT(k.revokedAt)}{k.revokedReason ? ` · ${k.revokedReason}` : ""}</p>}
                </div>
                {!k.revokedAt && <ApiButton url={`/api/account/api-keys/${k.id}`} method="DELETE" label="Revoke" busyLabel="Revoking…" confirm={`Revoke “${k.name}”? Anything using this key stops working immediately. This cannot be undone.`} confirmLabel="Revoke key" className="btn btn-danger btn-sm" fail="Could not revoke that key." />}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
