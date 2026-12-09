"use client";
import { useSyncExternalStore } from "react";
import { fetchMe } from "../me";
import { dedupeFavorites, moveFavorite, RECENT_TOOLS_MAX, type Favorite, type FavoriteKind } from "@/lib/favorites-shared";

/**
 * Favorites live in localStorage for anonymous visitors and in the account (/api/me/favorites) once signed in.
 * On the first signed-in load, browser favorites are merged into the account (idempotent upsert) and the local copy
 * is cleared. Recently used tools and recent searches always stay in this browser only.
 */
export const LS_FAVORITES = "cs2p:favorites";
export const LS_RECENT_TOOLS = "cs2p:recentTools";

export type FavState = { ready: boolean; signedIn: boolean; items: Favorite[]; error: string | null };

const INITIAL: FavState = { ready: false, signedIn: false, items: [], error: null };
let state: FavState = INITIAL;
const listeners = new Set<() => void>();

function set(next: Partial<FavState>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

function readLs<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function writeLs(key: string, v: unknown) {
  try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch {}
}

const readLocal = () => dedupeFavorites(readLs<unknown>(LS_FAVORITES, []));

async function api(method: string, payload?: unknown): Promise<Favorite[]> {
  const r = await fetch("/api/me/favorites", { method, credentials: "same-origin", headers: payload ? { "Content-Type": "application/json" } : undefined, body: payload ? JSON.stringify(payload) : undefined });
  const j = (await r.json().catch(() => ({}))) as { favorites?: unknown; error?: string };
  if (!r.ok) throw new Error(j.error || "Could not save your favorites.");
  return dedupeFavorites(j.favorites);
}

/** One-time import of the earlier device-only favorites (cs2p:favorites:v1, tool slugs) and recents (cs2p:recent:v1). */
const LEGACY_FAV = "cs2p:favorites:v1", LEGACY_RECENT = "cs2p:recent:v1";
function migrateLegacy() {
  const slugs = (k: string) => { const v = readLs<unknown>(k, []); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^[a-z0-9-]{1,80}$/.test(x)) : []; };
  const fav = slugs(LEGACY_FAV), rec = slugs(LEGACY_RECENT);
  if (fav.length) writeLs(LS_FAVORITES, dedupeFavorites([...readLs<unknown[]>(LS_FAVORITES, []), ...fav.map((ref) => ({ kind: "tool", ref }))]));
  if (rec.length && !readLs<unknown[]>(LS_RECENT_TOOLS, []).length) writeLs(LS_RECENT_TOOLS, rec.slice(0, 20).map((slug, i) => ({ slug, at: Date.now() - i * 1000 })));
  if (fav.length) writeLs(LEGACY_FAV, null);
  if (rec.length) writeLs(LEGACY_RECENT, null);
}

let initPromise: Promise<void> | null = null;

export function initFavorites(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    migrateLegacy();
    set({ items: readLocal() });
    const me = await fetchMe();
    if (!me.user) { set({ ready: true, signedIn: false }); return; }
    try {
      const local = readLocal();
      if (local.length) {
        const items = await api("POST", { items: local });
        writeLs(LS_FAVORITES, null); // merged into the account: the browser copy is no longer the source of truth
        set({ ready: true, signedIn: true, items });
      } else {
        set({ ready: true, signedIn: true, items: await api("GET") });
      }
    } catch (e) {
      set({ ready: true, signedIn: true, items: [], error: e instanceof Error ? e.message : "Could not load your favorites." });
    }
  })();
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => { if (e.key === LS_FAVORITES && !state.signedIn) set({ items: readLocal() }); });
  }
  return initPromise;
}

async function commit(next: Favorite[], remote: () => Promise<Favorite[]>) {
  const prev = state.items;
  set({ items: next, error: null });
  if (!state.signedIn) { writeLs(LS_FAVORITES, next); return; }
  try { set({ items: await remote() }); } catch (e) { set({ items: prev, error: e instanceof Error ? e.message : "Could not save your favorites." }); }
}

export const isFavorite = (items: Favorite[], f: Favorite) => items.some((x) => x.kind === f.kind && x.ref === f.ref);

export async function toggleFavorite(f: Favorite): Promise<boolean> {
  await initFavorites();
  const on = isFavorite(state.items, f);
  await commit(on ? state.items.filter((x) => !(x.kind === f.kind && x.ref === f.ref)) : [...state.items, f], () => api(on ? "DELETE" : "POST", f));
  return !on;
}

export async function moveFavoriteItem(f: Favorite, dir: -1 | 1): Promise<void> {
  await initFavorites();
  const next = moveFavorite(state.items, f, dir);
  if (next === state.items) return;
  await commit(next, () => api("PUT", { kind: f.kind, refs: next.filter((x) => x.kind === f.kind).map((x) => x.ref) }));
}

export async function clearAllFavorites(kind?: FavoriteKind): Promise<void> {
  await initFavorites();
  await commit(kind ? state.items.filter((x) => x.kind !== kind) : [], () => api("DELETE", kind ? { all: true, kind } : { all: true }));
}

function subscribe(l: () => void) {
  listeners.add(l);
  void initFavorites();
  return () => { listeners.delete(l); };
}

export function useFavorites(): FavState {
  return useSyncExternalStore(subscribe, () => state, () => INITIAL);
}

/* ---------- recently used tools (this browser only) ---------- */

export type RecentTool = { slug: string; at: number };
const recentListeners = new Set<() => void>();
let recentCache: RecentTool[] | null = null;

function readRecent(): RecentTool[] {
  const raw = readLs<unknown>(LS_RECENT_TOOLS, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is RecentTool => !!x && typeof x.slug === "string" && /^[a-z0-9-]{1,80}$/.test(x.slug) && typeof x.at === "number").slice(0, RECENT_TOOLS_MAX);
}

export function recordRecentTool(slug: string) {
  const next = [{ slug, at: Date.now() }, ...readRecent().filter((r) => r.slug !== slug)].slice(0, RECENT_TOOLS_MAX);
  writeLs(LS_RECENT_TOOLS, next);
  recentCache = next;
  for (const l of recentListeners) l();
}

export function clearRecentTools() {
  writeLs(LS_RECENT_TOOLS, null);
  recentCache = [];
  for (const l of recentListeners) l();
}

const EMPTY: RecentTool[] = [];
export function useRecentTools(): RecentTool[] {
  return useSyncExternalStore(
    (l) => { recentListeners.add(l); return () => { recentListeners.delete(l); }; },
    () => (recentCache ??= readRecent()),
    () => EMPTY,
  );
}
