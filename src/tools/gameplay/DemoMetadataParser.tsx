"use client";
import Link from "next/link";
import { useRef, useState, type DragEvent } from "react";
import { ResultRow } from "@/components/client-ui";
import { DEMO_SLICE_BYTES, HEADER_FIELDS, formatBytes, parseDemoStart, tickLabel, type DemoStart } from "./demo.logic";
import { SectionTitle, SourceLink, useCompleteOnce } from "./ui";

const SLUG = "cs2-demo-metadata-parser";
type State = { status: "idle" } | { status: "reading"; name: string } | { status: "done"; name: string; size: number; read: number; result: DemoStart } | { status: "failed"; name: string; message: string };

const show = (s: string) => s.replace(/\0/g, "");

export default function DemoMetadataParser() {
  const [state, setState] = useState<State>({ status: "idle" });
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const complete = useCompleteOnce(SLUG);

  async function read(file: File | undefined | null) {
    if (!file) return;
    setState({ status: "reading", name: file.name });
    try {
      // Only the first 256 KB is read into memory. Nothing is uploaded: there is no network request here.
      const buf = new Uint8Array(await file.slice(0, DEMO_SLICE_BYTES).arrayBuffer());
      const result = parseDemoStart(buf, file.size);
      setState({ status: "done", name: file.name, size: file.size, read: buf.length, result });
      if (result.kind === "cs2") complete();
    } catch {
      setState({ status: "failed", name: file.name, message: "Your browser could not read this file. Check that it still exists and is not open exclusively in another program." });
    }
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    void read(e.dataTransfer.files?.[0]);
  }

  const r = state.status === "done" ? state.result : null;

  return (
    <div>
      <div className="rounded-xl border border-[#1f6b3d] bg-[rgba(74,222,128,.07)] p-4">
        <p className="font-semibold text-silver">Your demo never leaves this device.</p>
        <p className="mt-1 text-sm text-mute">The file is opened by your browser and only its first {formatBytes(DEMO_SLICE_BYTES)} is read, locally. It is not uploaded, stored or sent to CS2Police or anyone else.</p>
      </div>

      <div
        className={`mt-4 rounded-xl border-2 border-dashed p-5 text-center ${over ? "border-blue bg-[rgba(66,141,255,.08)]" : "border-line-2"}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <label className="label !mb-2" htmlFor="dem-file">Choose a CS2 demo file (.dem)</label>
        <input ref={input} id="dem-file" type="file" accept=".dem" className="input mx-auto max-w-md" onChange={(e) => void read(e.target.files?.[0])} aria-describedby="dem-hint" />
        <p id="dem-hint" className="hint">Or drag a .dem file onto this box. Extract .bz2, .zst or .zip downloads first.</p>
      </div>

      <div className="mt-5" aria-live="polite">
        {state.status === "reading" && <p className="text-sm text-mute">Reading the start of {state.name}…</p>}
        {state.status === "failed" && <p className="text-sm text-danger" role="alert">{state.message}</p>}
        {state.status === "done" && r && r.kind !== "cs2" && (
          <div className="rounded-xl border border-[#7a2d3a] bg-[rgba(255,107,107,.07)] p-4" role="alert">
            <p className="font-semibold text-silver">{r.kind === "source1" ? "CS:GO (Source 1) demo — not supported" : r.kind === "unknown" ? "Not a CS2 demo" : "Could not read this demo"}</p>
            <p className="mt-1 text-sm text-mute break-words">{r.message}</p>
            <p className="mt-2 text-xs text-dim break-all">{state.name} · {formatBytes(state.size)}</p>
          </div>
        )}
        {state.status === "done" && r && r.kind === "cs2" && (
          <>
            <p className="flex flex-wrap items-center gap-2"><span className="badge badge-ok">Valid CS2 demo</span><span className="break-all text-sm text-mute">{state.name}</span></p>
            {r.warnings.map((w) => <p key={w} className="mt-2 text-sm text-warn"><span className="font-semibold">Note:</span> {w}</p>)}

            <SectionTitle>Header (CDemoFileHeader)</SectionTitle>
            <div>
              {HEADER_FIELDS.map((f) => {
                const v = r.header[f.key];
                if (v === undefined) return null;
                const text = typeof v === "boolean" ? (v ? "Yes" : "No") : typeof v === "string" ? show(v) : String(v);
                return <ResultRow key={f.num} label={`${f.label} · field ${f.num} ${f.proto}`} value={text === "" ? <span className="text-dim">(empty)</span> : text} copy={text === "" ? undefined : text} />;
              })}
            </div>
            {r.header.unknownFields.length > 0 && <p className="hint">Fields present that this reader does not know (newer than our copy of demo.proto): {r.header.unknownFields.join(", ")}.</p>}
            <p className="hint">Field 2 is named patch_version in the current demo.proto (older revisions call it network_protocol). The client name is whoever recorded the demo: “SourceTV Demo” for server-side recordings, a player name for demos recorded with the record command.</p>

            <SectionTitle>File</SectionTitle>
            <div>
              <ResultRow label="File size" value={`${formatBytes(state.size)} (${state.size.toLocaleString("en-US")} bytes)`} />
              <ResultRow label="Bytes read locally" value={formatBytes(state.read)} />
              <ResultRow label="Signature" value="PBDEMS2 (Source 2)" />
              <ResultRow label="File-info offset (bytes 8–11)" value={r.fileInfoOffset.toLocaleString("en-US")} />
              <ResultRow label="Spawn-groups offset (bytes 12–15)" value={r.spawnGroupsOffset.toLocaleString("en-US")} />
              <ResultRow label="Header payload" value={r.headerCompressed ? "Snappy-compressed" : "Uncompressed"} />
            </div>

            <SectionTitle>First commands in the file</SectionTitle>
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">The first demo commands found inside the bytes that were read</caption>
                <thead><tr><th scope="col">Offset</th><th scope="col">Command</th><th scope="col">Tick</th><th scope="col">Size</th><th scope="col">Compressed</th></tr></thead>
                <tbody>
                  {r.commands.map((c) => (
                    <tr key={c.offset}>
                      <td className="mono">{c.offset}</td>
                      <td>{c.name}{!c.complete && <span className="block text-xs text-dim">continues past the bytes read</span>}</td>
                      <td className="mono whitespace-nowrap">{tickLabel(c.tick)}</td>
                      <td className="mono whitespace-nowrap">{formatBytes(c.size)}</td>
                      <td>{c.compressed ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">Only the header is decoded. Rounds, players, scores and events are not parsed, and nothing here says anything about how anyone played.</p>
            <p className="hint">Want rounds, kills, damage, trades and KAST from one of your own demos? Signed-in players can upload it to the private <Link href="/match-review/demos" className="text-blue-2 underline">Demo analysis</Link> (the file is processed on our server and deleted straight after).</p>
          </>
        )}
      </div>

      {state.status !== "idle" && (
        <button type="button" className="btn btn-ghost btn-sm mt-4" onClick={() => { setState({ status: "idle" }); if (input.current) input.current.value = ""; }}>Clear</button>
      )}
      <p className="hint mt-4">
        Format reference: <SourceLink label="demo.proto (SteamDatabase/Protobufs)" url="https://github.com/SteamDatabase/Protobufs/blob/master/csgo/demo.proto" />, <SourceLink label="Protocol Buffers encoding" url="https://protobuf.dev/programming-guides/encoding/" /> and the <SourceLink label="Snappy format description" url="https://github.com/google/snappy/blob/main/format_description.txt" />.
      </p>
    </div>
  );
}
