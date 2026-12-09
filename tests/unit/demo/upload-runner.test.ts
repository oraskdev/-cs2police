import { mkdtempSync, readdirSync, rmSync, writeFileSync, existsSync, utimesSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DemoError, checkSize, cleanFileDate, cleanFileName, isCs2Demo, sniffDemo } from "@/lib/demo/validate";
import { isOurFile, saveUpload, sweepTmp, toPlainDemo, demoTmpDir } from "@/lib/demo/storage";
import { anonRssMb, runParser } from "@/lib/demo/runner";

const enc = (s: string) => new TextEncoder().encode(s);
const DEM = (n = 64) => { const b = new Uint8Array(n); b.set(enc("PBDEMS2\0")); return b; };
function streamOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream({ pull(c) { if (i < chunks.length) c.enqueue(chunks[i++]); else c.close(); } });
}

let dir = "";
beforeAll(() => { dir = mkdtempSync(path.join(os.tmpdir(), "demo-test-")); process.env.DEMO_TMP_DIR = dir; });
afterAll(() => { delete process.env.DEMO_TMP_DIR; rmSync(dir, { recursive: true, force: true }); });

describe("demo file validation (magic bytes, size, names)", () => {
  it("accepts CS2 demos and gzip/bzip2 containers by their magic bytes, whatever the file is called", () => {
    expect(sniffDemo(DEM())).toEqual({ ok: true, format: "dem" });
    expect(sniffDemo(new Uint8Array([0x1f, 0x8b, 8, 0, 0, 0, 0, 0]))).toEqual({ ok: true, format: "gzip" });
    expect(sniffDemo(enc("BZh91AY&SY"))).toEqual({ ok: true, format: "bzip2" });
    expect(isCs2Demo(DEM())).toBe(true);
  });
  it("rejects CS:GO demos, other files and too-short input with readable reasons", () => {
    const csgo = sniffDemo(enc("HL2DEMO\0........"));
    expect(csgo.ok).toBe(false); expect(!csgo.ok && csgo.reason).toMatch(/CS:GO/);
    expect(sniffDemo(enc("<html><body>")).ok).toBe(false);
    expect(sniffDemo(enc("PK\u0003\u0004zipfile")).ok).toBe(false);
    expect(sniffDemo(enc("PBDEMS2X")).ok).toBe(false); // wrong terminator
    expect(sniffDemo(enc("PBD")).ok).toBe(false);
    expect(sniffDemo(enc("BZh0xxxx")).ok).toBe(false); // invalid block size digit
  });
  it("checks sizes and cleans display names and file dates", () => {
    expect(checkSize(null, 100)).toBeNull();
    expect(checkSize(0, 100)).toMatch(/empty/);
    expect(checkSize(101, 100)).toMatch(/larger/);
    expect(checkSize(100, 100)).toBeNull();
    expect(cleanFileName("..%2F..%2Fetc%2Fpasswd")).toBe("passwd");
    expect(cleanFileName("C:\\\\Users\\\\me\\\\match<1>.dem")).toBe("match1.dem");
    expect(cleanFileName("")).toBe("demo.dem");
    expect(cleanFileName("a".repeat(300)).length).toBeLessThanOrEqual(120);
    expect(cleanFileDate(String(Date.UTC(2026, 10, 1)))?.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(cleanFileDate(String(Date.now() + 10 * 86_400_000))).toBeNull();
    expect(cleanFileDate("1000")).toBeNull();
    expect(cleanFileDate("abc")).toBeNull();
  });
});

describe("streaming upload to the temp directory", () => {
  it("writes the body to a private temp file and reports its size and format", async () => {
    const r = await saveUpload(streamOf([DEM(64).subarray(0, 4), DEM(64).subarray(4), new Uint8Array(1000)]), 10_000);
    expect(r.format).toBe("dem");
    expect(r.size).toBe(1064);
    expect(path.dirname(r.path)).toBe(path.resolve(dir));
    expect(isOurFile(r.path)).toBe(true);
  });
  it("rejects a wrong file after the first bytes and leaves nothing behind", async () => {
    const before = readdirSync(dir).length;
    const e = await saveUpload(streamOf([enc("GIF89a.."), new Uint8Array(100)]), 10_000).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DemoError);
    expect((e as DemoError).code).toBe("invalid");
    expect(readdirSync(dir).length).toBe(before);
  });
  it("stops reading once the size limit is passed and deletes the partial file", async () => {
    const before = readdirSync(dir).length;
    const e = await saveUpload(streamOf([DEM(), new Uint8Array(600), new Uint8Array(600)]), 1000).catch((x: unknown) => x);
    expect((e as DemoError).code).toBe("too_large");
    expect(readdirSync(dir).length).toBe(before);
  });
  it("rejects an empty body", async () => {
    expect(((await saveUpload(streamOf([]), 1000).catch((x: unknown) => x)) as DemoError).code).toBe("invalid");
    expect(((await saveUpload(null, 1000).catch((x: unknown) => x)) as DemoError).code).toBe("invalid");
  });
  it("unpacks gzip with a size limit and checks the CS2 stamp inside", async () => {
    const good = path.join(dir, "00000000-0000-0000-0000-000000000001.upload");
    writeFileSync(good, gzipSync(Buffer.concat([Buffer.from("PBDEMS2\0"), Buffer.alloc(5000)])));
    const plain = await toPlainDemo(good, "gzip", 100_000);
    expect(plain).not.toBe(good);
    expect(existsSync(plain)).toBe(true);
    const bomb = path.join(dir, "00000000-0000-0000-0000-000000000002.upload");
    writeFileSync(bomb, gzipSync(Buffer.concat([Buffer.from("PBDEMS2\0"), Buffer.alloc(2_000_000)])));
    expect(((await toPlainDemo(bomb, "gzip", 1_000_000).catch((x: unknown) => x)) as DemoError).code).toBe("too_large");
    const notDemo = path.join(dir, "00000000-0000-0000-0000-000000000003.upload");
    writeFileSync(notDemo, gzipSync(Buffer.from("hello world, not a demo")));
    expect(((await toPlainDemo(notDemo, "gzip", 1_000_000).catch((x: unknown) => x)) as DemoError).code).toBe("invalid");
    const broken = path.join(dir, "00000000-0000-0000-0000-000000000004.upload");
    writeFileSync(broken, gzipSync(Buffer.alloc(100_000)).subarray(0, 50));
    expect(((await toPlainDemo(broken, "gzip", 1_000_000).catch((x: unknown) => x)) as DemoError).code).toBe("damaged");
  });
  it("sweeps only old files of our own naming that are not in use", async () => {
    const keep = path.join(dir, "00000000-0000-0000-0000-00000000000a.upload");
    const old = path.join(dir, "00000000-0000-0000-0000-00000000000b.dem");
    const foreign = path.join(dir, "notes.txt");
    for (const f of [keep, old, foreign]) { writeFileSync(f, "x"); utimesSync(f, new Date(0), new Date(0)); }
    const n = await sweepTmp(new Set([path.resolve(keep)]), 3600_000);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(existsSync(keep)).toBe(true);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(foreign)).toBe(true);
    expect(isOurFile("/etc/passwd")).toBe(false);
    expect(isOurFile(path.join(demoTmpDir(), "..", "00000000-0000-0000-0000-00000000000a.upload"))).toBe(false);
  });
});

describe("isolated parser process (real native parser, limits enforced)", () => {
  it("fails cleanly for a file that is not a CS2 demo", async () => {
    const f = path.join(dir, "00000000-0000-0000-0000-000000000010.dem");
    writeFileSync(f, "definitely not a demo");
    const e = await runParser(f, { timeoutMs: 30_000, maxMemoryMb: 600 }).catch((x: unknown) => x);
    expect((e as DemoError).code).toBe("invalid");
  });
  it("survives a parser crash on a damaged demo (the child aborts, the server does not)", async () => {
    const f = path.join(dir, "00000000-0000-0000-0000-000000000011.dem");
    writeFileSync(f, Buffer.concat([Buffer.from("PBDEMS2\0"), Buffer.from([0xb9, 0xd6, 4, 5, 0xb4, 0xd6, 4, 5]), Buffer.alloc(64, 7)]));
    const e = await runParser(f, { timeoutMs: 30_000, maxMemoryMb: 600 }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DemoError);
    expect(["damaged", "invalid"]).toContain((e as DemoError).code);
  });
  it("kills the parser at the time limit", async () => {
    const script = path.join(dir, "slow.cjs");
    writeFileSync(script, "setTimeout(() => process.stdout.write('{}'), 20000);");
    const e = await runParser("/nonexistent", { timeoutMs: 300, maxMemoryMb: 600, script }).catch((x: unknown) => x);
    expect((e as DemoError).code).toBe("timeout");
  });
  it.runIf(anonRssMb(process.pid) !== null)("kills the parser when its heap memory passes the limit", async () => {
    const script = path.join(dir, "hungry.cjs");
    writeFileSync(script, "const a=[];const t=setInterval(()=>{a.push(Buffer.alloc(16*1024*1024,1));},20);setTimeout(()=>{clearInterval(t);process.stdout.write('{}')},15000);");
    const e = await runParser("/nonexistent", { timeoutMs: 20_000, maxMemoryMb: 150, script }).catch((x: unknown) => x);
    expect((e as DemoError).code).toBe("memory");
  });
  it("passes no secrets to the child process", async () => {
    process.env.SESSION_SECRET_PROBE = "should-not-leak";
    const script = path.join(dir, "env.cjs");
    writeFileSync(script, "process.stdout.write(JSON.stringify({ v: 1, header: {}, players: [], events: {}, roundTeams: [], env: Object.keys(process.env) }));");
    const r = await runParser("/nonexistent", { timeoutMs: 10_000, maxMemoryMb: 600, script });
    expect((r.raw as unknown as { env: string[] }).env.sort()).toEqual(["NODE_ENV", "PATH"]);
    delete process.env.SESSION_SECRET_PROBE;
  });
});
