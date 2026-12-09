/**
 * Upload validation for demo files. Pure: no I/O, so it is unit-tested directly.
 *
 * The file type is decided by magic bytes, never by the file name or the browser's Content-Type:
 *  - "PBDEMS2\0"  CS2 (Source 2) demo
 *  - 1F 8B        gzip (decompressed on the server, then the CS2 stamp is checked again)
 *  - "BZh"        bzip2 (Valve's match-download format; needs the bzip2 program on the server)
 *  - "HL2DEMO\0"  CS:GO (Source 1) demo: rejected with a clear message
 */

export const DEM_MAGIC = "PBDEMS2\0";
export const CSGO_MAGIC = "HL2DEMO\0";
export const MAGIC_BYTES_NEEDED = 8;

export type DemoFormat = "dem" | "gzip" | "bzip2";
export type Sniff = { ok: true; format: DemoFormat } | { ok: false; reason: string };

export class DemoError extends Error {
  constructor(public readonly code: "invalid" | "too_large" | "unsupported" | "timeout" | "memory" | "damaged" | "missing" | "disabled" | "internal", message: string) {
    super(message);
  }
}

const ascii = (b: Uint8Array, n: number) => String.fromCharCode(...b.subarray(0, n));

/** Identify a demo upload from its first bytes. Needs at least 8 bytes for a definite answer. */
export function sniffDemo(head: Uint8Array): Sniff {
  if (head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b) return { ok: true, format: "gzip" };
  if (head.length >= 4 && ascii(head, 3) === "BZh" && head[3] >= 0x31 && head[3] <= 0x39) return { ok: true, format: "bzip2" };
  if (head.length < MAGIC_BYTES_NEEDED) return { ok: false, reason: "The file is too small to be a CS2 demo." };
  const stamp = ascii(head, 8);
  if (stamp === DEM_MAGIC) return { ok: true, format: "dem" };
  if (stamp === CSGO_MAGIC) return { ok: false, reason: "This is a CS:GO (Source 1) demo. Only CS2 demos can be analysed." };
  return { ok: false, reason: "This is not a CS2 demo file (.dem). Upload the .dem file from your game's replays folder, or a .dem.gz / .dem.bz2 of it." };
}

/** True when the bytes start with the CS2 demo stamp (used after decompression). */
export function isCs2Demo(head: Uint8Array): boolean {
  return head.length >= 8 && ascii(head, 8) === DEM_MAGIC;
}

/** Declared size check before reading the body (Content-Length), and the same rule while streaming. */
export function checkSize(bytes: number | null, maxBytes: number): string | null {
  if (bytes === null || !Number.isFinite(bytes)) return null;
  if (bytes <= 0) return "The file is empty.";
  if (bytes > maxBytes) return `The file is larger than the ${Math.round(maxBytes / 1_000_000)} MB limit.`;
  return null;
}

/** Display name only (never used as a path): basename, no control characters, at most 120 characters. */
export function cleanFileName(raw: string | null | undefined): string {
  let s = "";
  try { s = decodeURIComponent(raw ?? ""); } catch { s = raw ?? ""; }
  s = s.split(/[\\/]/).pop() ?? "";
  s = s.replace(/[\u0000-\u001F\u007F<>"]/g, "").trim();
  if (!s) return "demo.dem";
  return s.length > 120 ? s.slice(0, 60) + "…" + s.slice(-59) : s;
}

/** File date from the browser (File.lastModified, ms). Ignored when missing, in the future, or before CS2 existed. */
export function cleanFileDate(raw: string | null | undefined, now = Date.now()): Date | null {
  const n = Number(raw);
  if (!raw || !Number.isFinite(n)) return null;
  if (n > now + 86_400_000 || n < Date.UTC(2023, 2, 1)) return null;
  return new Date(n);
}
