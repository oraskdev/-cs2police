import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { env } from "@/lib/env";
import { getAuth } from "@/lib/session";
import { sharedCard } from "@/lib/cards/server";
import { TOKEN_RE } from "@/lib/cards/types";
import { ShareButtons } from "@/components/cards/ShareButtons";
import { RevokeButton } from "@/components/cards/RevokeButton";

export const dynamic = "force-dynamic";

type P = { params: Promise<{ token: string }> };

/** Shared cards are never indexed: the page is noindex (meta + X-Robots-Tag from the proxy) and not in any sitemap. */
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { token } = await params;
  const c = TOKEN_RE.test(token) ? await sharedCard(token).catch(() => null) : null;
  if (!c) return { title: "Share link not found", robots: { index: false, follow: false } };
  const url = `${env.origin}/share/${token}`;
  const image = `${url}/image`;
  const title = `${c.data.title} · ${c.data.eyebrow}`;
  const description = `${c.data.eyebrow} shared from CS2Police.com. ${c.data.source}.`;
  return {
    title, description,
    robots: { index: false, follow: false, nocache: true },
    openGraph: { title, description, url, siteName: "CS2Police", type: "website", images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function SharePage({ params }: P) {
  const { token } = await params;
  const c = await sharedCard(token);
  if (!c) notFound();
  const auth = await getAuth();
  const owner = auth?.user.id === c.userId;
  const url = `${env.origin}/share/${token}`;
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Shared card · {c.data.eyebrow}</p>
      <h1 className="mt-1 break-words text-2xl font-bold md:text-3xl">{c.data.title}</h1>
      <p className="mt-2 max-w-3xl text-mute">Shared by a CS2Police user on {new Date(c.createdAt).toISOString().slice(0, 10)}. {c.data.source}.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- server-rendered PNG, already sized */}
      <img src={`/share/${token}/image`} alt={`${c.data.eyebrow}: ${c.data.title}`} width={1200} height={630} className="mt-6 h-auto w-full max-w-4xl rounded-2xl border border-line" />
      <div className="mt-4"><ShareButtons pageUrl={url} imageUrl={`/share/${token}/image`} title={c.data.title} filename={`cs2police-${c.data.kind.replace(/_/g, "-")}.png`} /></div>
      {owner && (
        <div className="card mt-6 max-w-4xl p-4 text-sm text-mute">
          <p>This is your share link. Only people you give it to can open it; it is not listed or indexed anywhere. Revoke it at any time.</p>
          <div className="mt-2 flex flex-wrap gap-2"><RevokeButton id={c.id} /><Link className="btn btn-ghost btn-sm" href="/dashboard/share-cards">All my share cards</Link></div>
        </div>
      )}
      <p className="mt-6 text-sm text-mute">Make your own cards from your training records, matches and configs in <Link className="text-blue-2 underline" href="/dashboard/share-cards">your share cards</Link>, or browse the <Link className="text-blue-2 underline" href="/configs">community config library</Link>.</p>
    </div>
  );
}
