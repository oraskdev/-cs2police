import { FieldNote } from "@/components/FieldNote";
import { neighbours } from "@/lib/neighbours";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  CHEATS_LABEL,
  COMMANDS,
  VERIFIED_BUILD,
  categoryInfo,
  commandMetaDescription,
  commandTitle,
  getCommand,
  relatedCommands,
  sourceLabel,
  type CommandEntry,
} from "@/content/commands";
import { pageMeta, breadcrumbLd, articleLd } from "@/lib/seo";
import { getTool } from "@/tools/registry";
import { Crumbs, Notice } from "@/components/ui";
import { CopyButton } from "@/components/client-ui";
import { JsonLd } from "@/components/JsonLd";

export const dynamicParams = false;

export function generateStaticParams() {
  return COMMANDS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = getCommand((await params).slug);
  if (!c) return {};
  return pageMeta({
    title: commandTitle(c),
    description: commandMetaDescription(c),
    path: `/commands/${c.slug}`,
    type: "article",
    publishedTime: c.updated,
    modifiedTime: c.updated,
    ogTitle: `${c.name} — CS2 console command`,
  });
}

function CodeLine({ code, label }: { code: string; label: string }) {
  return (
    <div className="flex min-w-0 items-stretch overflow-hidden rounded-[10px] border border-line bg-[#0a121f]">
      <pre className="mono m-0 min-w-0 flex-1 overflow-x-auto whitespace-pre px-4 py-3 text-sm leading-relaxed text-[#cfe1ff]" tabIndex={0} aria-label={label}>
        <code>{code}</code>
      </pre>
      <div className="flex shrink-0 items-center border-l border-line px-2">
        <CopyButton value={code} />
      </div>
    </div>
  );
}

function howToUse(c: CommandEntry): string[] {
  const out: string[] = [];
  if (c.name.startsWith("+")) {
    out.push(`${c.name} is a hold action, so it is meant to be bound to a key instead of typed. Open the console, enter a bind line such as the one in the syntax box, and the action runs for as long as that key is held. You can assign the same action in Settings under Keyboard / Mouse.`);
  } else if (c.type === "cvar") {
    out.push(`Open the developer console, type ${c.name} followed by a value and press Enter. Typing ${c.name} on its own prints the current value, which is a quick way to check what you are using before you change it.`);
  } else {
    out.push(`Open the developer console, type the command as shown in the syntax box and press Enter. To run it with one key press, attach it to a key with the bind command.`);
  }
  if (c.requiresCheats) {
    out.push(`This one is cheat-protected. It only works on a server where sv_cheats is 1, which means a local practice game or a private server you control. It has no effect in Premier, Competitive or any other official matchmaking mode.`);
  } else if (c.scope === "server") {
    out.push(`This is a server-side ${c.type === "cvar" ? "setting" : "command"}. It works when you host the game yourself or have administrator access to the server. On someone else's server, including official matchmaking, entering it changes nothing.`);
  } else if (c.type === "cvar") {
    out.push(`It is a client setting, so it applies to you on any server. To make sure it survives a reinstall, add the line to an autoexec.cfg file in the game's cfg folder.`);
  }
  return out;
}

export default async function CommandPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = getCommand((await params).slug);
  if (!c) notFound();

  const cat = categoryInfo(c.category);
  const nearby = neighbours(COMMANDS.filter((x) => x.category === c.category), (x) => x.slug === c.slug);
  const related = [...new Set([...relatedCommands(c), ...nearby])];
  const tools = [...cat.tools, { slug: "cs2-console-commands", label: "CS2 Console Command Search" }]
    .map((t) => ({ ...t, meta: getTool(t.slug) }))
    .filter((t) => t.meta?.status === "live");
  const path = `/commands/${c.slug}`;
  const title = commandTitle(c);
  const description = commandMetaDescription(c);
  const kind = c.type === "cvar" ? "Setting (cvar)" : "Command";

  const facts: { label: string; value: ReactNode }[] = [
    { label: "Type", value: kind },
    { label: "Default", value: c.defaultValue !== undefined ? <span className="mono break-all text-silver">{c.defaultValue}</span> : <span className="text-dim">{c.type === "cvar" ? "Not listed" : "None (action)"}</span> },
    { label: "Accepted values", value: c.valueRange ?? <span className="text-dim">{c.type === "cvar" ? "No enforced range in the current build" : "See syntax"}</span> },
    { label: "Requires cheats", value: c.requiresCheats ? <span className="badge badge-warn !whitespace-normal !normal-case !tracking-normal">{CHEATS_LABEL}</span> : "No" },
    { label: "Where it applies", value: c.scope === "server" ? "Server (host or admin only)" : "Client (your own game)" },
    { label: "Category", value: <Link href={`/commands#${cat.id}`} className="text-blue-2 underline underline-offset-4">{cat.label}</Link> },
    { label: "Last checked", value: <time dateTime={c.updated} className="mono">{c.updated}</time> },
  ];

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Commands", href: "/commands" }, { name: cat.label, href: `/commands#${cat.id}` }, { name: c.name }]} />

      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">CS2 console {c.type === "cvar" ? "setting" : "command"} · {cat.label}</p>
        <h1 className="mono mt-2 break-all text-[1.7rem] font-bold leading-tight md:text-[2.3rem]">{c.name}</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">{c.summary}</p>
      </header>

      {c.requiresCheats && (
        <div className="mt-6 max-w-3xl">
          <Notice tone="warn" title={CHEATS_LABEL}>
            This is a practice command. It does nothing in matchmaking or on servers you do not control.
          </Notice>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0">
          <section aria-labelledby="syntax-h">
            <h2 id="syntax-h" className="text-xl font-bold">Syntax</h2>
            <div className="mt-3"><CodeLine code={c.syntax} label={`Syntax for ${c.name}`} /></div>
          </section>

          <section aria-labelledby="facts-h" className="mt-8">
            <h2 id="facts-h" className="text-xl font-bold">Quick facts</h2>
            <div className="table-wrap mt-3">
              <table className="table">
                <tbody>
                  {facts.map((f) => (
                    <tr key={f.label}>
                      <th scope="row" className="w-[9.5rem] !whitespace-normal align-top">{f.label}</th>
                      <td className="break-words text-[#cdd8ea]">{f.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="prose-cs mt-2">
            <h2>What {c.name} does</h2>
            {c.details.map((p, i) => <p key={i}>{p}</p>)}
          </section>

          <FieldNote path={path} />
          <section aria-labelledby="examples-h" className="mt-8">
            <h2 id="examples-h" className="text-2xl font-bold">Examples</h2>
            <ul className="mt-4 space-y-4">
              {c.examples.map((e) => (
                <li key={e.code} className="min-w-0">
                  <CodeLine code={e.code} label={`Example: ${e.code}`} />
                  <p className="mt-1.5 text-sm text-mute">{e.note}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="prose-cs mt-2">
            <h2>How to use it</h2>
            {howToUse(c).map((p, i) => <p key={i}>{p}</p>)}
            <p>
              New to the console? The <Link href="/commands">CS2 console commands</Link> page explains how to enable and open it.
            </p>
          </section>

          {related.length > 0 && (
            <section aria-labelledby="related-h" className="mt-10">
              <h2 id="related-h" className="text-2xl font-bold">Related commands</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {related.map((r) => (
                  <li key={r.slug} className="min-w-0">
                    <Link href={`/commands/${r.slug}`} prefetch={false} className="panel panel-hover group flex h-full min-w-0 flex-col p-4">
                      <span className="mono break-all font-semibold text-silver group-hover:text-blue-2">{r.name}</span>
                      <span className="mt-1 text-sm leading-snug text-mute">{r.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <aside className="space-y-6">
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">Keep exploring</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href={`/commands#${cat.id}`} className="text-blue-2 underline underline-offset-4">All {cat.label.toLowerCase()} commands</Link></li>
              <li><Link href="/commands" className="text-blue-2 underline underline-offset-4">Full CS2 command list</Link></li>
              {tools.map((t) => (
                <li key={t.slug}><Link href={`/${t.slug}`} className="text-blue-2 underline underline-offset-4">{t.meta?.name ?? t.label}</Link></li>
              ))}
            </ul>
          </div>

          <div className="panel p-5">
            <h2 className="display text-base font-semibold">Sources</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-dim">Last checked</dt><dd className="mono text-silver"><time dateTime={c.updated}>{c.updated}</time></dd></div>
              <div><dt className="text-dim">Verified against</dt><dd className="text-mute">CS2 build {VERIFIED_BUILD.patch}, dated {VERIFIED_BUILD.date}</dd></div>
              <div>
                <dt className="text-dim">References</dt>
                <dd>
                  <ul className="mt-1 space-y-1.5">
                    {c.sources.map((s) => (
                      <li key={s}><a href={s} rel="noopener nofollow" target="_blank" className="break-words text-blue-2 underline underline-offset-2">{sourceLabel(s)}</a></li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          </div>
          <Notice>CS2Police is independent and not affiliated with Valve. Game updates can change defaults and remove commands; check the date above.</Notice>
        </aside>
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Commands", path: "/commands" }, { name: c.name, path }])} />
      <JsonLd data={articleLd({ title, description, path, published: c.updated, modified: c.updated })} />
    </div>
  );
}
