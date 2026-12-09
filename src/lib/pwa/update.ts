/**
 * Service-worker update protocol, shared by the page and its tests. No React, no DOM globals: everything is passed in.
 *
 * 1. A new /sw.js installs and WAITS (it does not call skipWaiting by itself).
 * 2. The page sees `registration.waiting` (now or after `updatefound` → `installed`) while a controller exists, and
 *    shows "A new version is available — Reload".
 * 3. On click the page posts { type: "SKIP_WAITING" } to the waiting worker, which activates and claims the page.
 * 4. On `controllerchange` the page reloads exactly once, so it never keeps running stale code.
 */

export const SKIP_WAITING = { type: "SKIP_WAITING" } as const;

type WorkerLike = { state: string; postMessage(msg: unknown): void; addEventListener(t: "statechange", fn: () => void): void };
export type RegistrationLike = {
  waiting: WorkerLike | null;
  installing: WorkerLike | null;
  addEventListener(t: "updatefound", fn: () => void): void;
};
export type ContainerLike = {
  controller: unknown;
  addEventListener(t: "controllerchange", fn: () => void): void;
};

/** Calls `onWaiting` once a new worker is installed and waiting to replace the current controller. */
export function watchForUpdate(reg: RegistrationLike, container: ContainerLike, onWaiting: (w: WorkerLike) => void): void {
  // First install (no controller yet) is not an "update": nothing to announce.
  if (reg.waiting && container.controller) onWaiting(reg.waiting);
  reg.addEventListener("updatefound", () => {
    const w = reg.installing;
    if (!w) return;
    w.addEventListener("statechange", () => {
      if (w.state === "installed" && container.controller) onWaiting(w);
    });
  });
}

/** Activates the waiting worker and reloads the page once it has taken control. */
export function applyUpdate(waiting: WorkerLike, container: ContainerLike, reload: () => void): void {
  let reloaded = false;
  container.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    reload();
  });
  waiting.postMessage(SKIP_WAITING);
}

/**
 * Registration is limited to HTTPS. On http://localhost a production build registers only when a test opts in
 * (localStorage "cs2p:sw-localhost" = "1"), so other browser tests and local development never get a worker.
 */
export const LOCALHOST_OPT_IN = "cs2p:sw-localhost";
export function shouldRegister(loc: { protocol: string; hostname: string }, production: boolean, localOptIn: boolean): boolean {
  if (loc.protocol === "https:") return true;
  return production && localOptIn && (loc.hostname === "localhost" || loc.hostname === "127.0.0.1");
}
