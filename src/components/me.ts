export type Me = { user: null | { name: string; avatar: string | null; staff: boolean } };

let mePromise: Promise<Me> | null = null;

/** One /api/me request per page load, shared by the header, favorites and anything else that needs auth state. */
export function fetchMe(): Promise<Me> {
  if (!mePromise) {
    mePromise = fetch("/api/me", { credentials: "same-origin" })
      .then((r) => r.json() as Promise<Me>)
      .catch(() => ({ user: null }));
  }
  return mePromise;
}
