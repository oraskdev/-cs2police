import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readdir, stat, unlink, open } from "node:fs/promises";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import { DemoError, MAGIC_BYTES_NEEDED, isCs2Demo, sniffDemo, type DemoFormat } from "./validate";

/**
 * Temporary demo files. Uploads are streamed to the OS temp directory (or DEMO_TMP_DIR), never held in memory
 * whole, and are deleted as soon as they have been parsed. A scheduled job removes anything left behind.
 */

export function demoTmpDir(): string {
  return process.env.DEMO_TMP_DIR || path.join(/* turbopackIgnore: true */ os.tmpdir(), "cs2police-demos");
}

/** Only files inside our temp directory with our own naming are ever deleted. */
export function isOurFile(p: string): boolean {
  const dir = path.resolve(demoTmpDir());
  const abs = path.resolve(p);
  return path.dirname(abs) === dir && /^[0-9a-f-]{36}\.(upload|dem)$/.test(path.basename(abs));
}

export async function removeFile(p: string | null | undefined): Promise<void> {
  if (!p || !isOurFile(p)) return;
  await unlink(p).catch(() => {});
}

async function ensureDir() {
  await mkdir(demoTmpDir(), { recursive: true, mode: 0o700 });
}

/**
 * Streams an upload to a new temp file, enforcing `maxBytes` while reading and checking the magic bytes as soon as
 * the first 8 bytes arrive (a wrong file is rejected without reading the rest). Deletes the partial file on failure.
 */
export async function saveUpload(body: ReadableStream<Uint8Array> | null, maxBytes: number): Promise<{ path: string; size: number; format: DemoFormat }> {
  if (!body) throw new DemoError("invalid", "No file was received.");
  await ensureDir();
  const file = path.join(demoTmpDir(), `${randomUUID()}.upload`);
  const out = createWriteStream(file, { mode: 0o600 });
  const reader = body.getReader();
  let size = 0;
  let head = new Uint8Array(0);
  let format: DemoFormat | null = null;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.length) continue;
      size += value.length;
      if (size > maxBytes) throw new DemoError("too_large", `The file is larger than the ${Math.round(maxBytes / 1_000_000)} MB limit.`);
      if (!format && head.length < MAGIC_BYTES_NEEDED) {
        const merged = new Uint8Array(head.length + value.length);
        merged.set(head); merged.set(value, head.length);
        head = merged.subarray(0, Math.min(merged.length, 64));
        if (head.length >= MAGIC_BYTES_NEEDED) {
          const s = sniffDemo(head);
          if (!s.ok) throw new DemoError("invalid", s.reason);
          format = s.format;
        }
      }
      if (!out.write(value)) await new Promise<void>((r) => out.once("drain", () => r()));
    }
    await new Promise<void>((resolve, reject) => out.end((e?: Error | null) => (e ? reject(e) : resolve())));
    if (!format) {
      const s = sniffDemo(head);
      if (!s.ok) throw new DemoError("invalid", s.reason);
      format = s.format;
    }
    return { path: file, size, format };
  } catch (e) {
    // Wait for the stream to close (the file may still be opening), so the unlink below really removes it.
    if (!out.closed) await new Promise<void>((r) => { out.once("close", () => r()); out.destroy(); });
    await reader.cancel().catch(() => {});
    await unlink(file).catch(() => {});
    throw e;
  }
}

/** Counts bytes through a stream and fails once the limit is passed (zip-bomb guard). */
function limiter(maxBytes: number) {
  let n = 0;
  return new Transform({
    transform(chunk: Buffer, _enc, cb) {
      n += chunk.length;
      if (n > maxBytes) cb(new DemoError("too_large", `The demo is larger than ${Math.round(maxBytes / 1_000_000)} MB once decompressed.`));
      else cb(null, chunk);
    },
  });
}

let bzip2Path: string | null | undefined;
function findBzip2(): string | null {
  if (bzip2Path !== undefined) return bzip2Path;
  bzip2Path = ["/usr/bin/bzip2", "/bin/bzip2", "/usr/local/bin/bzip2"].find((p) => existsSync(p)) ?? null;
  return bzip2Path;
}
export function bzip2Supported(): boolean { return findBzip2() !== null; }

/**
 * Returns the path of a plain .dem: the upload itself, or a new decompressed temp file (the caller deletes both).
 * The decompressed output is size-limited and its CS2 stamp is checked.
 */
export async function toPlainDemo(file: string, format: DemoFormat, maxBytes: number): Promise<string> {
  if (format === "dem") return file;
  const outPath = path.join(demoTmpDir(), `${randomUUID()}.dem`);
  try {
    if (format === "gzip") {
      await pipeline(createReadStream(file), createGunzip(), limiter(maxBytes), createWriteStream(outPath, { mode: 0o600 }));
    } else {
      const bin = findBzip2();
      if (!bin) throw new DemoError("unsupported", "This server can't unpack .bz2 files. Extract the .dem file first (7-Zip or `bunzip2`) and upload that.");
      const child = spawn(/* turbopackIgnore: true */ bin, ["-dc", file], { stdio: ["ignore", "pipe", "ignore"] });
      const exited = new Promise<number>((resolve) => child.once("close", (code) => resolve(code ?? 1)));
      try {
        await pipeline(child.stdout, limiter(maxBytes), createWriteStream(outPath, { mode: 0o600 }));
      } catch (e) { child.kill("SIGKILL"); throw e; }
      if ((await exited) !== 0) throw new DemoError("damaged", "The .bz2 file could not be unpacked. It may be incomplete.");
    }
  } catch (e) {
    await unlink(outPath).catch(() => {});
    if (e instanceof DemoError) throw e;
    throw new DemoError("damaged", "The compressed file could not be unpacked. It may be incomplete or damaged.");
  }
  const fh = await open(outPath, "r");
  const head = Buffer.alloc(8);
  await fh.read(head, 0, 8, 0).finally(() => fh.close());
  if (!isCs2Demo(head)) { await unlink(outPath).catch(() => {}); throw new DemoError("invalid", "The compressed file does not contain a CS2 demo."); }
  return outPath;
}

/** Deletes our temp files older than `olderThanMs` that are not in `keep`. Returns how many were removed. */
export async function sweepTmp(keep: Set<string>, olderThanMs: number, now = Date.now()): Promise<number> {
  let names: string[] = [];
  try { names = await readdir(demoTmpDir()); } catch { return 0; }
  let n = 0;
  for (const name of names) {
    const p = path.join(demoTmpDir(), name);
    if (!isOurFile(p) || keep.has(path.resolve(p))) continue;
    try {
      const s = await stat(p);
      if (now - s.mtimeMs < olderThanMs) continue;
      await unlink(p);
      n++;
    } catch { /* already gone */ }
  }
  return n;
}
