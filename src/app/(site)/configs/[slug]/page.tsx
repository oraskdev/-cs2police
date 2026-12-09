import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { abs } from "@/lib/seo";
import { env } from "@/lib/env";
import { getAuth, isStaff } from "@/lib/session";
import { Crumbs, Notice } from "@/components/ui";
import { compatibility } from "@/lib/config-vault";
import { getForViewer } from "@/lib/config-library/server";
import { STATUS_LABEL, type LibraryStatus } from "@/lib/config-library/constants";
import { crosshairFromText } from "@/lib/config-library/shared";
import CrosshairPreview from "@/tools/config/CrosshairPreview";
import { ShareButtons } from "@/components/cards/ShareButtons";
import { Community, CopyDownload, Unpublish } from "./ConfigActions";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const auth = await getAuth();
  const c = await getForViewer(slug, auth ? { id: auth.user.id, staff: isStaff(auth.user.role) } : null);
  return { auth, c };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const { c } = await load(slug);
  if (!c) return { title: "Config not found", robots: { index: false, follow: false } };
  const title = `${c.title}: ${c.typeLabel} config for CS2`;
  const description = (c.description || `A ${c.typeLabel.toLowerCase()} config for Counter-Strike 2 shared in the CS2Police community library${c.creator ? ` by ${c.creator}` : ""}. Copy or download it, with a compatibility check.`).slice(0, 158);
  const url = abs(`/configs/${c.slug}`);
  const image = c.status === "approved" ? `${env.origin}/og/config/${c.slug}` : `${env.origin}/og?title=${encodeURIComponent("CS2 Config Library")}`;
  return {
    title, description,
    alternates: { canonical: url },
    // Indexed only when approved and useful: a description of 80+ characters or a drawable crosshair preview.
    robots: c.indexable ? { index: true, follow: true, "max-image-preview": "large" } : { index: false, follow: true },
    openGraph: { title, description, url, type: "article", images: [{ url: image, width: 1200, height: 630, alt: c.title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ConfigPage({ params }: P) {
  const { slug } = await params;
  const { auth, c } = await load(slug);
  if (!c) notFound();
  const compat = compatibility(c.text);
  const crosshair = c.hasCrosshair ? crosshairFromText(c.text) : null;
  const infos = c.findings.filter((f) => f.severity !== "block");

  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Config library", href: "/configs" }, { name: c.title }]} />
      {c.status !== "approved" && (
        <div className="mt-4"><Notice tone={c.status === "pending" ? "info" : "warn"} title={`${STATUS_LABEL[c.status as LibraryStatus]}: not public`}>
          {c.status === "pending" ? "Only you and moderators can see this page until a moderator approves it." : "Only you and moderators can see this page."}
          {c.moderationReason ? ` Moderator note: ${c.moderationReason}` : ""}
        </Notice></div>
      )}
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">{c.typeLabel} config</p>
        <h1 className="mt-1 break-words text-3xl font-bold">{c.title}</h1>
        <p className="mt-2 text-sm text-mute">
          {c.creator ? <>Shared by <span className="text-silver">{c.creator}</span> (Steam name)</> : "Shared by a player who chose to stay anonymous"}
          {c.approvedAt ? ` · published ${c.approvedAt.slice(0, 10)}` : ""} · {c.copyCount} copies · {c.downloadCount} downloads
        </p>
        {c.description && <p className="mt-4 whitespace-pre-wrap break-words leading-relaxed text-[#cdd8ea]">{c.description}</p>}
      </header>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 content-start gap-6">
          {crosshair && <section aria-label="Crosshair preview"><CrosshairPreview crosshair={crosshair} /></section>}
          <section className="card p-4" aria-labelledby="text-h">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 id="text-h" className="font-semibold text-silver">Config text</h2>
              {c.status === "approved" && <CopyDownload slug={c.slug} text={c.text} />}
            </div>
            <pre className="mono max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/30 p-3 text-xs">{c.text}</pre>
            <p className="mt-2 text-xs text-mute">Save it as a .cfg file in your CS2 <span className="mono">game/csgo/cfg</span> folder and run <span className="mono">exec filename</span> in the console. Read it before you use it.</p>
          </section>
          <section className="card p-4" aria-labelledby="compat-h">
            <h2 id="compat-h" className="font-semibold text-silver">Compatibility notice</h2>
            <p className="mt-1 text-sm text-mute">Checked against {compat.checkedAgainst} commands verified on CS2 build {compat.build}: {compat.verified.length} recognised · {compat.binds} binds · {compat.aliases} aliases{compat.skipped ? ` · ${compat.skipped} lines not understood` : ""}.</p>
            {compat.server.length > 0 && <p className="mt-2 text-sm text-amber-200">Server-side only (no effect unless you host): {compat.server.map((x, i) => <span key={x.name}>{i ? ", " : ""}<Link className="mono underline" href={`/commands/${x.slug}`}>{x.name}</Link></span>)}</p>}
            {compat.unknown.length > 0 && <p className="mt-2 text-sm text-mute">Not in our verified reference (may still be valid, or removed since CS:GO): <span className="mono">{compat.unknown.slice(0, 30).join(", ")}{compat.unknown.length > 30 ? ` +${compat.unknown.length - 30} more` : ""}</span></p>}
            {!compat.server.length && !compat.unknown.length && <p className="mt-2 text-sm text-emerald-200">Every command is in our verified reference.</p>}
            {(c.owner || auth && isStaff(auth.user.role)) && infos.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-mute">{infos.map((f) => <li key={f.code}>{f.message}</li>)}</ul>}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          <div className="card p-4">
            {c.status === "approved"
              ? <Community slug={c.slug} signedIn={!!auth} owner={c.owner} rating={c.rating} favorited={c.favorited} favoriteCount={c.favoriteCount} />
              : <p className="text-sm text-mute">Ratings, favourites and reports open once the config is published.</p>}
            {c.owner && (c.status === "approved" || c.status === "pending") && <div className="mt-3 border-t border-line pt-3"><p className="mb-2 text-sm text-mute">You published this config. Unpublishing removes it from the library; your vault copy stays.</p><Unpublish slug={c.slug} /></div>}
          </div>
          {c.status === "approved" && (
            <div className="card p-4">
              <h2 className="font-semibold text-silver">Share card</h2>
              {/* eslint-disable-next-line @next/next/no-img-element -- server-rendered PNG */}
              <img src={`/og/config/${c.slug}`} alt={`Card for ${c.title}`} width={1200} height={630} className="mt-2 h-auto w-full rounded-lg border border-line" loading="lazy" />
              <div className="mt-2"><ShareButtons pageUrl={abs(`/configs/${c.slug}`)} imageUrl={`/og/config/${c.slug}`} title={c.title} filename={`${c.slug}.png`} /></div>
            </div>
          )}
          <p className="text-sm text-mute">Keep your own configs in the <Link className="text-blue-2 underline" href="/vault">Cloud Config Vault</Link>, or build one with the <Link className="text-blue-2 underline" href="/tools/config-studio">Config Studio</Link>.</p>
        </aside>
      </div>
    </div>
  );
}
