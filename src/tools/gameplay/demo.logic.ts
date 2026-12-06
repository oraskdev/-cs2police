/**
 * Minimal, offline reader for the start of a Counter-Strike 2 (Source 2) demo file.
 *
 * Layout (see Valve's demo.proto, mirrored by SteamDatabase/Protobufs):
 *   bytes 0-7   magic "PBDEMS2\0"
 *   bytes 8-11  int32 LE: offset of the CDemoFileInfo command
 *   bytes 12-15 int32 LE: offset of the spawn-groups command
 *   then a stream of commands: varint command, varint tick, varint size, payload[size]
 * A command with bit 64 (DEM_IsCompressed) set has a Snappy-compressed payload.
 * Only the header command (DEM_FileHeader = 1 -> CDemoFileHeader) is decoded. No gameplay is parsed.
 */

export const DEMO_MAGIC_S2 = "PBDEMS2\0";
export const DEMO_MAGIC_S1 = "HL2DEMO\0";
export const DEM_IS_COMPRESSED = 64;
/** How much of the file the UI reads. */
export const DEMO_SLICE_BYTES = 256 * 1024;
const MAX_DECOMPRESSED = 8 * 1024 * 1024;

/** EDemoCommands from demo.proto. */
export const DEMO_COMMANDS: Record<number, string> = {
  0: "DEM_Stop", 1: "DEM_FileHeader", 2: "DEM_FileInfo", 3: "DEM_SyncTick", 4: "DEM_SendTables", 5: "DEM_ClassInfo",
  6: "DEM_StringTables", 7: "DEM_Packet", 8: "DEM_SignonPacket", 9: "DEM_ConsoleCmd", 10: "DEM_CustomData",
  11: "DEM_CustomDataCallbacks", 12: "DEM_UserCmd", 13: "DEM_FullPacket", 14: "DEM_SaveGame", 15: "DEM_SpawnGroups",
  16: "DEM_AnimationData", 17: "DEM_AnimationHeader", 18: "DEM_Recovery",
};

export class DemoParseError extends Error {}

export type Varint = { value: number; lo32: number; next: number };

/**
 * Reads a base-128 varint. `value` is exact up to 2^53; `lo32` always holds the exact low 32 bits,
 * which is what a protobuf int32 needs (negative int32 values are sent as ten-byte varints).
 */
export function readVarint(buf: Uint8Array, pos: number): Varint {
  let value = 0;
  let lo = 0;
  let mul = 1;
  for (let i = 0; i < 10; i++) {
    if (pos + i >= buf.length) throw new DemoParseError("Unexpected end of data inside a varint.");
    const b = buf[pos + i];
    const bits = b & 0x7f;
    value += bits * mul;
    if (i < 5) lo = (lo | (bits << (7 * i))) >>> 0;
    mul *= 128;
    if ((b & 0x80) === 0) return { value, lo32: lo, next: pos + i + 1 };
  }
  throw new DemoParseError("Varint is longer than ten bytes.");
}

export type ProtoField =
  | { field: number; wire: 0; value: number; lo32: number }
  | { field: number; wire: 1 | 2 | 5; bytes: Uint8Array };

/** Splits a protobuf message into its top-level fields (wire types 0, 1, 2 and 5). */
export function readProto(buf: Uint8Array): ProtoField[] {
  const out: ProtoField[] = [];
  let pos = 0;
  while (pos < buf.length) {
    const tag = readVarint(buf, pos);
    pos = tag.next;
    const field = Math.floor(tag.value / 8);
    const wire = tag.lo32 & 7;
    if (field === 0) throw new DemoParseError("Invalid protobuf field number 0.");
    if (wire === 0) {
      const v = readVarint(buf, pos);
      pos = v.next;
      out.push({ field, wire, value: v.value, lo32: v.lo32 });
    } else if (wire === 1 || wire === 5) {
      const n = wire === 1 ? 8 : 4;
      if (pos + n > buf.length) throw new DemoParseError("Unexpected end of data inside a fixed-width field.");
      out.push({ field, wire, bytes: buf.subarray(pos, pos + n) });
      pos += n;
    } else if (wire === 2) {
      const len = readVarint(buf, pos);
      pos = len.next;
      if (pos + len.value > buf.length) throw new DemoParseError("Unexpected end of data inside a length-delimited field.");
      out.push({ field, wire, bytes: buf.subarray(pos, pos + len.value) });
      pos += len.value;
    } else {
      throw new DemoParseError(`Unsupported protobuf wire type ${wire}.`);
    }
  }
  return out;
}

/** Decompresses a raw Snappy block (the format used inside demo commands; not the framed format). */
export function snappyDecompress(src: Uint8Array, maxLength = MAX_DECOMPRESSED): Uint8Array {
  const head = readVarint(src, 0);
  const total = head.value;
  if (total > maxLength) throw new DemoParseError("Compressed block declares an unreasonably large size.");
  const out = new Uint8Array(total);
  let ip = head.next;
  let op = 0;
  const need = (n: number) => { if (ip + n > src.length) throw new DemoParseError("Snappy data is truncated."); };
  while (ip < src.length) {
    const tag = src[ip++];
    const type = tag & 3;
    if (type === 0) {
      let len = tag >>> 2;
      if (len >= 60) {
        const extra = len - 59;
        need(extra);
        len = 0;
        for (let i = 0; i < extra; i++) len += src[ip + i] * 2 ** (8 * i);
        ip += extra;
      }
      len += 1;
      need(len);
      if (op + len > total) throw new DemoParseError("Snappy literal overruns the declared size.");
      out.set(src.subarray(ip, ip + len), op);
      ip += len;
      op += len;
      continue;
    }
    let len: number;
    let offset: number;
    if (type === 1) {
      need(1);
      len = ((tag >>> 2) & 7) + 4;
      offset = ((tag >>> 5) << 8) | src[ip++];
    } else if (type === 2) {
      need(2);
      len = (tag >>> 2) + 1;
      offset = src[ip] | (src[ip + 1] << 8);
      ip += 2;
    } else {
      need(4);
      len = (tag >>> 2) + 1;
      offset = src[ip] + src[ip + 1] * 256 + src[ip + 2] * 65536 + src[ip + 3] * 16777216;
      ip += 4;
    }
    if (offset === 0 || offset > op) throw new DemoParseError("Snappy copy points outside the output.");
    if (op + len > total) throw new DemoParseError("Snappy copy overruns the declared size.");
    for (let i = 0; i < len; i++, op++) out[op] = out[op - offset];
  }
  if (op !== total) throw new DemoParseError("Snappy block is shorter than its declared size.");
  return out;
}

/** CDemoFileHeader, field numbers from demo.proto. */
export type DemoFileHeader = {
  demoFileStamp?: string;       // 1
  patchVersion?: number;        // 2 (named network_protocol in older revisions of demo.proto)
  serverName?: string;          // 3
  clientName?: string;          // 4
  mapName?: string;             // 5
  gameDirectory?: string;       // 6
  fullpacketsVersion?: number;  // 7
  allowClientsideEntities?: boolean;  // 8
  allowClientsideParticles?: boolean; // 9
  addons?: string;              // 10
  demoVersionName?: string;     // 11
  demoVersionGuid?: string;     // 12
  buildNum?: number;            // 13
  game?: string;                // 14
  serverStartTick?: number;     // 15
  /** Field numbers present in the message that this reader does not know. */
  unknownFields: number[];
};

export const HEADER_FIELDS: { num: number; proto: string; key: keyof Omit<DemoFileHeader, "unknownFields">; type: "string" | "int32" | "bool"; label: string }[] = [
  { num: 1, proto: "demo_file_stamp", key: "demoFileStamp", type: "string", label: "Demo file stamp" },
  { num: 2, proto: "patch_version", key: "patchVersion", type: "int32", label: "Patch version" },
  { num: 3, proto: "server_name", key: "serverName", type: "string", label: "Server name" },
  { num: 4, proto: "client_name", key: "clientName", type: "string", label: "Client name (recorder)" },
  { num: 5, proto: "map_name", key: "mapName", type: "string", label: "Map" },
  { num: 6, proto: "game_directory", key: "gameDirectory", type: "string", label: "Game directory" },
  { num: 7, proto: "fullpackets_version", key: "fullpacketsVersion", type: "int32", label: "Full packets version" },
  { num: 8, proto: "allow_clientside_entities", key: "allowClientsideEntities", type: "bool", label: "Allow client-side entities" },
  { num: 9, proto: "allow_clientside_particles", key: "allowClientsideParticles", type: "bool", label: "Allow client-side particles" },
  { num: 10, proto: "addons", key: "addons", type: "string", label: "Addons" },
  { num: 11, proto: "demo_version_name", key: "demoVersionName", type: "string", label: "Demo version name" },
  { num: 12, proto: "demo_version_guid", key: "demoVersionGuid", type: "string", label: "Demo version GUID" },
  { num: 13, proto: "build_num", key: "buildNum", type: "int32", label: "Build number" },
  { num: 14, proto: "game", key: "game", type: "string", label: "Game" },
  { num: 15, proto: "server_start_tick", key: "serverStartTick", type: "int32", label: "Server start tick" },
];

const utf8 = new TextDecoder("utf-8");

export function decodeFileHeader(payload: Uint8Array): DemoFileHeader {
  const h: DemoFileHeader = { unknownFields: [] };
  const rec = h as unknown as Record<string, unknown>;
  for (const f of readProto(payload)) {
    const def = HEADER_FIELDS.find((d) => d.num === f.field);
    if (!def) { if (!h.unknownFields.includes(f.field)) h.unknownFields.push(f.field); continue; }
    if (def.type === "string" && f.wire === 2) rec[def.key] = utf8.decode(f.bytes);
    else if (def.type === "int32" && f.wire === 0) rec[def.key] = f.lo32 | 0;
    else if (def.type === "bool" && f.wire === 0) rec[def.key] = f.value !== 0;
    else throw new DemoParseError(`Field ${def.proto} has an unexpected wire type.`);
  }
  return h;
}

export type DemoCommand = { offset: number; command: number; name: string; compressed: boolean; tick: number; size: number; complete: boolean };

export type DemoStart =
  | { kind: "source1"; message: string }
  | { kind: "unknown"; message: string }
  | { kind: "error"; message: string }
  | {
      kind: "cs2";
      /** Bytes 8-11: where the CDemoFileInfo summary command starts. 0 or negative when the recording was not closed cleanly. */
      fileInfoOffset: number;
      /** Bytes 12-15: where the spawn-groups command starts. */
      spawnGroupsOffset: number;
      header: DemoFileHeader;
      headerCompressed: boolean;
      /** The first commands that fit completely inside the slice that was read. */
      commands: DemoCommand[];
      warnings: string[];
    };

function ascii(buf: Uint8Array, from: number, to: number): string {
  let s = "";
  for (let i = from; i < to && i < buf.length; i++) s += String.fromCharCode(buf[i]);
  return s;
}

/** The pre-game tick is stored as uint32 0xFFFFFFFF, i.e. -1. */
export function tickLabel(tick: number): string {
  return tick === 0xffffffff ? "-1 (pre-game)" : String(tick);
}

/**
 * Parses the first bytes of a demo. `bytes` may be a slice of the file; `fileSize` is the full size.
 * Never throws: problems are returned as { kind: "error" }.
 */
export function parseDemoStart(bytes: Uint8Array, fileSize: number = bytes.length, maxCommands = 12): DemoStart {
  if (bytes.length < 16) return { kind: "error", message: "This file is too small to be a demo (fewer than 16 bytes)." };
  const magic = ascii(bytes, 0, 8);
  if (magic === DEMO_MAGIC_S1) {
    return { kind: "source1", message: "This is a Source 1 demo (HL2DEMO), the format used by CS:GO. This tool only reads Counter-Strike 2 (Source 2, PBDEMS2) demos. CS:GO demos cannot be played in CS2 either." };
  }
  if (magic !== DEMO_MAGIC_S2) {
    return { kind: "unknown", message: "This does not look like a Counter-Strike 2 demo: the file does not start with the PBDEMS2 signature. Compressed downloads (.dem.bz2, .dem.zst, .zip) must be extracted first." };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fileInfoOffset = view.getInt32(8, true);
  const spawnGroupsOffset = view.getInt32(12, true);
  const warnings: string[] = [];
  if (fileInfoOffset <= 0) warnings.push("The file-info offset is empty. That usually means the recording was not closed cleanly (for example a demo copied from a live match or recovered after a crash).");
  else if (fileInfoOffset >= fileSize) warnings.push("The file-info offset points beyond the end of the file, so the file may be truncated.");
  if (spawnGroupsOffset > 0 && spawnGroupsOffset >= fileSize) warnings.push("The spawn-groups offset points beyond the end of the file, so the file may be truncated.");

  const commands: DemoCommand[] = [];
  let header: DemoFileHeader | null = null;
  let headerCompressed = false;
  let pos = 16;
  try {
    while (pos < bytes.length && commands.length < maxCommands) {
      const offset = pos;
      const cmd = readVarint(bytes, pos);
      const tick = readVarint(bytes, cmd.next);
      const size = readVarint(bytes, tick.next);
      const compressed = (cmd.lo32 & DEM_IS_COMPRESSED) !== 0;
      const command = cmd.lo32 & ~DEM_IS_COMPRESSED;
      const complete = size.next + size.value <= bytes.length;
      commands.push({ offset, command, name: DEMO_COMMANDS[command] ?? `Unknown (${command})`, compressed, tick: tick.value, size: size.value, complete });
      if (!complete) break;
      if (command === 1 && !header) {
        const raw = bytes.subarray(size.next, size.next + size.value);
        header = decodeFileHeader(compressed ? snappyDecompress(raw) : raw);
        headerCompressed = compressed;
      }
      pos = size.next + size.value;
    }
  } catch (e) {
    if (!header) return { kind: "error", message: `The demo signature is valid but the header could not be decoded: ${e instanceof Error ? e.message : "unknown error"}` };
    warnings.push("Stopped listing commands early because the data after the header could not be read.");
  }
  if (!header) return { kind: "error", message: "The demo signature is valid but no file header command was found at the start of the file. The file may be damaged." };
  if (header.demoFileStamp !== undefined && header.demoFileStamp.replace(/\0/g, "") !== "PBDEMS2") warnings.push("The header’s file stamp does not match the PBDEMS2 signature.");
  return { kind: "cs2", fileInfoOffset, spawnGroupsOffset, header, headerCompressed, commands, warnings };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
