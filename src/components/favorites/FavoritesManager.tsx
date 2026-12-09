"use client";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import type { Favorite, FavoriteKind } from "@/lib/favorites-shared";
import type { FavoritesCatalog } from "@/lib/favorites";
import { clearAllFavorites, clearRecentTools, moveFavoriteItem, toggleFavorite, useFavorites, useRecentTools } from "./store";
import { StarIcon } from "./FavoriteButton";
import { SteamSignIn } from "../HeaderClient";

const KINDS: { kind: FavoriteKind; title: string; empty: ReactNode }[] = [
  { kind: "tool", title: "Favorite tools", empty: <>No favorite tools yet. Use the <b>Favorite</b> button on any tool page or the star on a tool card.</> },
  { kind: "map", title: "Favorite maps", empty: <>No favorite maps yet. Star a map on its <Link className="text-blue-2 underline" href="/maps">callouts page</Link>.</> },
  { kind: "category", title: "Favorite categories", empty: <>No favorite categories yet. Star a category heading in the <Link className="text-blue-2 underline" href="/tools">tools directory</Link>.</> },
];

const fmtAgo = (at: number) => new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** Favorites + recently used tools. Used on /favorites (works anonymously) and in the dashboard's Favorites tab. */
export function FavoritesManager({ catalog, headingLevel = 2 }: { catalog: FavoritesCatalog; headingLevel?: 2 | 3 }) {
  const { ready, signedIn, items, error } = useFavorites();
  const recent = useRecentTools();
  const [status, setStatus] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const H = headingLevel === 2 ? "h2" : "h3";

  const info = (f: Favorite): { name: string; href: string; sub?: string } => {
    if (f.kind === "tool") { const t = catalog.tools[f.ref]; return { name: t?.name ?? f.ref, href: `/${f.ref}`, sub: t?.blurb }; }
    if (f.kind === "map") { const m = catalog.maps[f.ref]; return { name: m ? `${m.name} callouts` : f.ref, href: `/maps/${f.ref}`, sub: m?.file }; }
    const c = catalog.categories[f.ref];
    return { name: c?.label ?? f.ref, href: `/tools#cat-${f.ref}` };
  };

  const move = async (f: Favorite, dir: -1 | 1, list: Favorite[]) => {
    const i = list.findIndex((x) => x.ref === f.ref);
    const j = i + dir;
    await moveFavoriteItem(f, dir);
    setStatus(`Moved ${info(f).name} to position ${j + 1} of ${list.length}.`);
    // Keep keyboard focus on the moved item's control (or its sibling control at either end of the list).
    requestAnimationFrame(() => {
      const atEdge = (dir === -1 && j === 0) || (dir === 1 && j === list.length - 1);
      const which = atEdge ? (dir === -1 ? "down" : "up") : dir === -1 ? "up" : "down";
      root.current?.querySelector<HTMLButtonElement>(`[data-move="${f.kind}:${f.ref}:${which}"]`)?.focus();
    });
  };

  const remove = async (f: Favorite) => {
    await toggleFavorite(f);
    setStatus(`Removed ${info(f).name} from favorites.`);
  };

  return (
    <div ref={root} className="grid gap-6">
      <p className="text-sm text-mute">
        {!ready ? "Loading your favorites…" : signedIn ? "Your favorites are saved to your account and sync across devices." : <>Favorites are stored only in this browser. <SteamSignIn className="text-blue-2 underline" label="Sign in with Steam" /> to keep them on your account.</>}
        {" "}Recently used tools are always kept in this browser only.
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <p className="sr-only" role="status" aria-live="polite">{status}</p>

      {KINDS.map(({ kind, title, empty }) => {
        const list = items.filter((x) => x.kind === kind);
        const id = `fav-${kind}-h`;
        return (
          <section key={kind} aria-labelledby={id}>
            <H id={id} className="text-lg font-bold">{title} <span className="text-sm font-normal text-dim">({list.length})</span></H>
            {list.length === 0 ? <p className="mt-2 rounded-xl border border-dashed border-line-2 p-4 text-sm text-mute">{empty}</p> : (
              <ol className="mt-3 grid gap-2" data-testid={`fav-list-${kind}`}>
                {list.map((f, i) => {
                  const it = info(f);
                  return (
                    <li key={f.ref} className="panel flex flex-wrap items-center gap-3 p-3">
                      <span className="mono w-6 text-center text-sm text-dim" aria-hidden="true">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <Link href={it.href} className="font-semibold text-silver hover:text-blue-2">{it.name}</Link>
                        {it.sub && <span className="block truncate text-sm text-mute">{it.sub}</span>}
                      </span>
                      <span className="flex gap-1">
                        <button type="button" className="btn btn-ghost btn-sm" data-move={`${kind}:${f.ref}:up`} disabled={i === 0} onClick={() => move(f, -1, list)} aria-label={`Move ${it.name} up`}>↑</button>
                        <button type="button" className="btn btn-ghost btn-sm" data-move={`${kind}:${f.ref}:down`} disabled={i === list.length - 1} onClick={() => move(f, 1, list)} aria-label={`Move ${it.name} down`}>↓</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(f)} aria-label={`Remove ${it.name} from favorites`}><StarIcon filled size={14} /> Remove</button>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}

      <section aria-labelledby="recent-tools-h">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <H id="recent-tools-h" className="text-lg font-bold">Recently used tools</H>
          {recent.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { clearRecentTools(); setStatus("History cleared."); }}>Clear history</button>}
        </div>
        {recent.length === 0 ? <p className="mt-2 rounded-xl border border-dashed border-line-2 p-4 text-sm text-mute">No tools opened in this browser yet.</p> : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2" data-testid="recent-tools">
            {recent.filter((r) => catalog.tools[r.slug]).map((r) => (
              <li key={r.slug} className="panel flex items-center justify-between gap-3 p-3">
                <Link href={`/${r.slug}`} className="font-semibold text-silver hover:text-blue-2">{catalog.tools[r.slug].name}</Link>
                <span className="text-xs text-dim"><time dateTime={new Date(r.at).toISOString()}>{fmtAgo(r.at)}</time></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {items.length > 0 && (
        <div>
          <button type="button" className="btn btn-danger btn-sm" onClick={async () => {
            if (!window.confirm("Remove all favorites? This cannot be undone.")) return;
            await clearAllFavorites();
            setStatus("All favorites removed.");
          }}>Clear all favorites</button>
        </div>
      )}
    </div>
  );
}
