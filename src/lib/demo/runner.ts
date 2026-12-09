import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { DemoError } from "./validate";
import type { RawDemo } from "./analyze";

/**
 * Runs worker/demo-parse.cjs in a separate Node process so the native parser can never crash, block or bloat the
 * web server. Hard limits: wall-clock timeout, heap-memory guard (RssAnon from /proc, checked every 200 ms) and an
 * output size cap. The child gets no environment secrets: only PATH and NODE_ENV are passed on.
 */

const MAX_OUTPUT = 48 * 1024 * 1024;

export function parserScript(): string {
  return process.env.DEMO_PARSER_SCRIPT || path.join(/* turbopackIgnore: true */ process.cwd(), "worker", "demo-parse.cjs");
}

/** The parser script and the native package are present (checked without loading the native module here). */
export function parserInstalled(): boolean {
  return existsSync(parserScript()) && existsSync(path.join(/* turbopackIgnore: true */ process.cwd(), "node_modules", "@laihoe", "demoparser2", "package.json"));
}

/** Heap (anonymous) resident memory of a process in MB, or null when /proc is not available (non-Linux). */
export function anonRssMb(pid: number): number | null {
  try {
    const s = readFileSync(`/proc/${pid}/status`, "utf8");
    const m = /RssAnon:\s+(\d+)\s+kB/.exec(s) ?? /VmRSS:\s+(\d+)\s+kB/.exec(s);
    return m ? Number(m[1]) / 1024 : null;
  } catch { return null; }
}

export type RunOpts = { timeoutMs: number; maxMemoryMb: number; script?: string };

export function runParser(file: string, opts: RunOpts): Promise<{ raw: RawDemo; ms: number; peakMb: number | null }> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--max-old-space-size=" + Math.max(64, Math.floor(opts.maxMemoryMb)), opts.script ?? parserScript(), file], {
      cwd: /* turbopackIgnore: true */ process.cwd(),
      env: { PATH: process.env.PATH ?? "/usr/bin:/bin", NODE_ENV: process.env.NODE_ENV ?? "production" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks: Buffer[] = [];
    let outLen = 0, err = "", killedFor: DemoError | null = null, peak: number | null = null;
    const kill = (e: DemoError) => { if (!killedFor) { killedFor = e; child.kill("SIGKILL"); } };

    const timer = setTimeout(() => kill(new DemoError("timeout", `Parsing took longer than ${Math.round(opts.timeoutMs / 1000)} seconds and was stopped. Try a shorter demo.`)), opts.timeoutMs);
    const guard = setInterval(() => {
      if (!child.pid) return;
      const mb = anonRssMb(child.pid);
      if (mb !== null) { peak = Math.max(peak ?? 0, mb); if (mb > opts.maxMemoryMb) kill(new DemoError("memory", "This demo needs more memory than the server allows for one analysis. Try a shorter demo.")); }
    }, 200);
    timer.unref?.(); guard.unref?.();

    child.stdout.on("data", (b: Buffer) => { outLen += b.length; if (outLen > MAX_OUTPUT) kill(new DemoError("internal", "The parser produced too much output.")); else chunks.push(b); });
    child.stderr.on("data", (b: Buffer) => { if (err.length < 2000) err += b.toString("utf8"); });
    child.once("error", (e) => { clearTimeout(timer); clearInterval(guard); reject(new DemoError("internal", `The parser could not be started (${e.message.slice(0, 80)}).`)); });
    child.once("close", (code, signal) => {
      clearTimeout(timer); clearInterval(guard);
      const ms = Date.now() - started;
      if (killedFor) return reject(killedFor);
      if (code === 0) {
        try { return resolve({ raw: JSON.parse(Buffer.concat(chunks).toString("utf8")) as RawDemo, ms, peakMb: peak === null ? null : Math.round(peak) }); }
        catch { return reject(new DemoError("internal", "The parser returned unreadable output.")); }
      }
      const first = err.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
      if (code === 2 && /not a CS2/i.test(first)) return reject(new DemoError("invalid", "This is not a CS2 (Source 2) demo file."));
      // A Rust panic aborts the child (SIGABRT / exit 134): almost always a truncated or corrupted file.
      if (signal === "SIGABRT" || code === 134 || /panicked|out of range|unexpected end|eof/i.test(err)) return reject(new DemoError("damaged", "The demo file seems damaged or incomplete (for example, a download that did not finish). Try downloading it again."));
      if (signal === "SIGKILL") return reject(new DemoError("memory", "The parser was stopped by the server (out of memory). Try a shorter demo."));
      reject(new DemoError("damaged", "The demo could not be read. It may be damaged or from an unsupported game version."));
    });
  });
}
