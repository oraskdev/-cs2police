import { describe, expect, it } from "vitest";
import { DemoParseError, decodeFileHeader, formatBytes, parseDemoStart, readProto, readVarint, snappyDecompress, tickLabel } from "@/tools/gameplay/demo.logic";

// ── tiny test-side encoders ───────────────────────────────────────────────
const enc = new TextEncoder();
function varint(n: number): number[] {
  const out: number[] = [];
  let v = n;
  while (v >= 128) { out.push((v % 128) | 0x80); v = Math.floor(v / 128); }
  out.push(v);
  return out;
}
/** int32 as protobuf encodes it: negatives are sign-extended to 64 bits (ten bytes). */
function varintInt32(n: number): number[] {
  if (n >= 0) return varint(n);
  let v = BigInt.asUintN(64, BigInt(n));
  const out: number[] = [];
  while (v >= 128n) { out.push(Number(v & 127n) | 0x80); v >>= 7n; }
  out.push(Number(v));
  return out;
}
const str = (field: number, s: string) => { const b = [...enc.encode(s)]; return [...varint(field * 8 + 2), ...varint(b.length), ...b]; };
const int = (field: number, n: number) => [...varint(field * 8), ...varintInt32(n)];
const bool = (field: number, b: boolean) => [...varint(field * 8), b ? 1 : 0];

/** Valid raw Snappy using literals only. */
function snappyLiteral(data: number[]): number[] {
  const out = [...varint(data.length)];
  for (let i = 0; i < data.length; i += 60) {
    const chunk = data.slice(i, i + 60);
    out.push((chunk.length - 1) << 2, ...chunk);
  }
  return out;
}

function headerMessage(): number[] {
  return [
    ...str(1, "PBDEMS2\0"), ...int(2, 14090), ...str(3, "Valve Counter-Strike 2 eu_west Server (srcds1234-fra1)"), ...str(4, "SourceTV Demo"),
    ...str(5, "de_mirage"), ...str(6, "/home/csgo/game/csgo"), ...int(7, 2), ...bool(8, true), ...bool(9, true), ...str(10, ""),
    ...str(11, "valve_demo_2"), ...str(12, "8e9d71ab-04a1-4c01-bb61-acfede27c046"), ...int(13, 10345), ...str(14, "csgo"), ...int(15, 512),
  ];
}
function demoFile(opts: { compressed?: boolean; fileInfo?: number; extra?: number[] } = {}): Uint8Array {
  const msg = headerMessage();
  const payload = opts.compressed ? snappyLiteral(msg) : msg;
  const bytes = [
    ...enc.encode("PBDEMS2\0"),
    ...le32(opts.fileInfo ?? 123456), ...le32(120000),
    ...varint(opts.compressed ? 1 | 64 : 1), ...varint(0xffffffff), ...varint(payload.length), ...payload,
    ...(opts.extra ?? []),
  ];
  return new Uint8Array(bytes);
}
function le32(n: number): number[] {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setInt32(0, n, true);
  return [...b];
}

// ── tests ─────────────────────────────────────────────────────────────────
describe("varint and protobuf wire reader", () => {
  it("reads varints", () => {
    expect(readVarint(new Uint8Array([0x00]), 0)).toMatchObject({ value: 0, next: 1 });
    expect(readVarint(new Uint8Array([0x96, 0x01]), 0)).toMatchObject({ value: 150, next: 2 });
    expect(readVarint(new Uint8Array([0xff, 0xff, 0xff, 0xff, 0x0f]), 0)).toMatchObject({ value: 0xffffffff, lo32: 0xffffffff, next: 5 });
    expect(readVarint(new Uint8Array(varintInt32(-1)), 0).lo32 | 0).toBe(-1);
    expect(() => readVarint(new Uint8Array([0x80]), 0)).toThrow(DemoParseError);
    expect(() => readVarint(new Uint8Array(11).fill(0x80), 0)).toThrow(/longer than ten/);
  });
  it("splits a message into fields of each wire type", () => {
    const msg = new Uint8Array([...int(2, 7), ...str(5, "de_nuke"), 0x0d + 16 * 0, 1, 2, 3, 4, (4 << 3) | 1, 1, 2, 3, 4, 5, 6, 7, 8]);
    const f = readProto(msg);
    expect(f.map((x) => [x.field, x.wire])).toEqual([[2, 0], [5, 2], [1, 5], [4, 1]]);
    expect(f[0]).toMatchObject({ value: 7 });
    expect(new TextDecoder().decode((f[1] as { bytes: Uint8Array }).bytes)).toBe("de_nuke");
    expect((f[2] as { bytes: Uint8Array }).bytes).toHaveLength(4);
    expect((f[3] as { bytes: Uint8Array }).bytes).toHaveLength(8);
  });
  it("rejects truncated or unsupported data", () => {
    expect(() => readProto(new Uint8Array([...varint(5 * 8 + 2), 10, 1, 2]))).toThrow(/length-delimited/);
    expect(() => readProto(new Uint8Array([(1 << 3) | 3]))).toThrow(/wire type 3/);
    expect(() => readProto(new Uint8Array([0x00, 0x00]))).toThrow(/field number 0/);
  });
});

describe("CDemoFileHeader", () => {
  it("decodes every field by its demo.proto number", () => {
    const h = decodeFileHeader(new Uint8Array(headerMessage()));
    expect(h).toMatchObject({
      demoFileStamp: "PBDEMS2\0", patchVersion: 14090, serverName: "Valve Counter-Strike 2 eu_west Server (srcds1234-fra1)", clientName: "SourceTV Demo",
      mapName: "de_mirage", gameDirectory: "/home/csgo/game/csgo", fullpacketsVersion: 2, allowClientsideEntities: true, allowClientsideParticles: true,
      addons: "", demoVersionName: "valve_demo_2", demoVersionGuid: "8e9d71ab-04a1-4c01-bb61-acfede27c046", buildNum: 10345, game: "csgo", serverStartTick: 512,
      unknownFields: [],
    });
  });
  it("handles negative int32, UTF-8 and unknown fields", () => {
    const h = decodeFileHeader(new Uint8Array([...int(15, -1), ...str(3, "Сервер ✓"), ...str(40, "future"), ...int(41, 1)]));
    expect(h.serverStartTick).toBe(-1);
    expect(h.serverName).toBe("Сервер ✓");
    expect(h.unknownFields).toEqual([40, 41]);
    expect(h.mapName).toBeUndefined();
  });
  it("rejects a known field with the wrong wire type", () => {
    expect(() => decodeFileHeader(new Uint8Array(int(5, 3)))).toThrow(/map_name/);
  });
});

describe("snappy", () => {
  it("round-trips literal blocks, including long ones", () => {
    const data = Array.from({ length: 300 }, (_, i) => (i * 7) % 251);
    expect([...snappyDecompress(new Uint8Array(snappyLiteral(data)))]).toEqual(data);
  });
  it("decodes extended-length literals", () => {
    const data = Array.from({ length: 100 }, (_, i) => i);
    // tag 60 << 2 = one extra length byte holding len-1
    expect([...snappyDecompress(new Uint8Array([...varint(100), 60 << 2, 99, ...data]))]).toEqual(data);
  });
  it("decodes copies with 1-, 2- and 4-byte offsets, including overlapping runs", () => {
    const abc = [...enc.encode("abc")];
    // "abc" + copy1(len 6, offset 3) => "abcabcabc"
    const c1 = new Uint8Array([9, (3 - 1) << 2, ...abc, ((6 - 4) << 2) | 1, 3]);
    expect(new TextDecoder().decode(snappyDecompress(c1))).toBe("abcabcabc");
    // "abc" + copy2(len 5, offset 3) => "abcabcab"
    const c2 = new Uint8Array([8, (3 - 1) << 2, ...abc, ((5 - 1) << 2) | 2, 3, 0]);
    expect(new TextDecoder().decode(snappyDecompress(c2))).toBe("abcabcab");
    // "a" + copy4(len 4, offset 1) => "aaaaa"
    const c4 = new Uint8Array([5, 0, 97, ((4 - 1) << 2) | 3, 1, 0, 0, 0]);
    expect(new TextDecoder().decode(snappyDecompress(c4))).toBe("aaaaa");
  });
  it("rejects corrupt input", () => {
    expect(() => snappyDecompress(new Uint8Array([4, (3 - 1) << 2, 1, 2, 3]))).toThrow(/shorter/);
    expect(() => snappyDecompress(new Uint8Array([3, ((4 - 4) << 2) | 1, 5]))).toThrow(/outside the output/);
    expect(() => snappyDecompress(new Uint8Array([2, (3 - 1) << 2, 1, 2, 3]))).toThrow(/overruns/);
    expect(() => snappyDecompress(new Uint8Array([5, (5 - 1) << 2, 1, 2]))).toThrow(/truncated/);
    expect(() => snappyDecompress(new Uint8Array([...varint(999999999)]), 1024)).toThrow(/unreasonably large/);
  });
});

describe("parseDemoStart", () => {
  it("reads an uncompressed header and the offsets", () => {
    const file = demoFile({ extra: [...varint(8 | 64), ...varint(0xffffffff), ...varint(4), 9, 9, 9, 9, ...varint(3), ...varint(0), ...varint(0)] });
    const r = parseDemoStart(file, 200000);
    if (r.kind !== "cs2") throw new Error(JSON.stringify(r));
    expect(r.fileInfoOffset).toBe(123456);
    expect(r.spawnGroupsOffset).toBe(120000);
    expect(r.headerCompressed).toBe(false);
    expect(r.header.mapName).toBe("de_mirage");
    expect(r.header.buildNum).toBe(10345);
    expect(r.warnings).toEqual([]);
    expect(r.commands.map((c) => c.name)).toEqual(["DEM_FileHeader", "DEM_SignonPacket", "DEM_SyncTick"]);
    expect(r.commands[0]).toMatchObject({ offset: 16, compressed: false, tick: 0xffffffff, complete: true });
    expect(r.commands[1]).toMatchObject({ compressed: true, size: 4 });
  });
  it("reads a Snappy-compressed header", () => {
    const r = parseDemoStart(demoFile({ compressed: true }), 200000);
    if (r.kind !== "cs2") throw new Error(JSON.stringify(r));
    expect(r.headerCompressed).toBe(true);
    expect(r.header.serverName).toMatch(/^Valve Counter-Strike 2/);
    expect(r.header.demoVersionGuid).toBe("8e9d71ab-04a1-4c01-bb61-acfede27c046");
  });
  it("warns about an unfinished recording and out-of-range offsets", () => {
    const a = parseDemoStart(demoFile({ fileInfo: 0 }), 200000);
    expect(a.kind === "cs2" && a.warnings[0]).toMatch(/not closed cleanly/);
    const b = parseDemoStart(demoFile(), 5000);
    expect(b.kind === "cs2" && b.warnings.join(" ")).toMatch(/truncated/);
  });
  it("stops at a command that does not fit in the slice without failing", () => {
    const r = parseDemoStart(demoFile({ extra: [...varint(7), ...varint(10), ...varint(5000), 1, 2, 3] }), 200000);
    if (r.kind !== "cs2") throw new Error(JSON.stringify(r));
    expect(r.commands).toHaveLength(2);
    expect(r.commands[1]).toMatchObject({ name: "DEM_Packet", complete: false, size: 5000 });
  });
  it("rejects CS:GO Source 1 demos with a clear message", () => {
    const s1 = new Uint8Array(1072);
    s1.set(enc.encode("HL2DEMO\0"));
    const r = parseDemoStart(s1);
    expect(r.kind).toBe("source1");
    expect(r.kind === "source1" && r.message).toMatch(/CS:GO/);
  });
  it("rejects other files, tiny files and broken headers", () => {
    expect(parseDemoStart(new Uint8Array(enc.encode("BZh91AY&SY-----------"))).kind).toBe("unknown");
    expect(parseDemoStart(new Uint8Array(8)).kind).toBe("error");
    const noHeader = new Uint8Array([...enc.encode("PBDEMS2\0"), ...le32(1), ...le32(1), ...varint(7), ...varint(0), ...varint(0)]);
    expect(parseDemoStart(noHeader)).toMatchObject({ kind: "error", message: expect.stringMatching(/no file header/) });
    const broken = new Uint8Array([...enc.encode("PBDEMS2\0"), ...le32(1), ...le32(1), ...varint(1), ...varint(0), ...varint(3), 0x2a, 0x7f, 0x01]);
    expect(parseDemoStart(broken)).toMatchObject({ kind: "error", message: expect.stringMatching(/could not be decoded/) });
  });
  it("formats helpers", () => {
    expect(tickLabel(0xffffffff)).toBe("-1 (pre-game)");
    expect(tickLabel(128)).toBe("128");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(262144)).toBe("256.0 KB");
    expect(formatBytes(157286400)).toBe("150.0 MB");
  });
});
