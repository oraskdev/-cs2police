/**
 * SteamID parsing and conversion. Pure functions, no network access.
 * User input is only ever parsed as text: we never fetch a user-supplied URL (SSRF prevention).
 */
const BASE = 76561197960265728n; // SteamID64 for account 0 in universe 1 (public), type 1 (individual), instance 1
const MAX_ACCOUNT = 0xffffffffn;

export type ParsedSteamInput =
  | { kind: "steamid64"; steamId64: string }
  | { kind: "vanity"; vanity: string }
  | { kind: "invalid"; reason: string };

export function isSteamId64(s: string): boolean {
  if (!/^7656119\d{10}$/.test(s)) return false;
  const n = BigInt(s);
  return n > BASE && n - BASE <= MAX_ACCOUNT;
}

export function accountIdToSteamId64(accountId: bigint | number): string {
  const a = BigInt(accountId);
  if (a <= 0n || a > MAX_ACCOUNT) throw new Error("account id out of range");
  return (BASE + a).toString();
}

export function steamId64ToAccountId(id64: string): number {
  if (!isSteamId64(id64)) throw new Error("invalid SteamID64");
  return Number(BigInt(id64) - BASE);
}

export function toSteamId2(id64: string): string {
  const a = steamId64ToAccountId(id64);
  // CS2/Source 2 era games print universe 1; legacy GoldSrc/Source 1 printed 0.
  return `STEAM_1:${a & 1}:${Math.floor(a / 2)}`;
}

export function toSteamId3(id64: string): string {
  return `[U:1:${steamId64ToAccountId(id64)}]`;
}

export function allFormats(id64: string) {
  const accountId = steamId64ToAccountId(id64);
  const s2 = toSteamId2(id64);
  return {
    steamId64: id64,
    steamId2: s2,
    steamId2Legacy: s2.replace("STEAM_1", "STEAM_0"),
    steamId3: toSteamId3(id64),
    accountId,
    hex: BigInt(id64).toString(16),
    profileUrl: `https://steamcommunity.com/profiles/${id64}`,
    friendCodeHint: accountId,
  };
}

const VANITY_RE = /^[A-Za-z0-9_-]{2,32}$/;

/**
 * Accepts: SteamID64, STEAM_X:Y:Z, [U:1:N], steamcommunity.com/profiles/<id64>,
 * steamcommunity.com/id/<vanity>, or (when allowBareVanity) a bare vanity name.
 */
export function parseSteamInput(raw: string, opts: { allowBareVanity?: boolean } = {}): ParsedSteamInput {
  const input = (raw ?? "").trim();
  if (!input) return { kind: "invalid", reason: "Enter a Steam profile URL or SteamID." };
  if (input.length > 200) return { kind: "invalid", reason: "That input is too long to be a Steam profile." };

  if (/^\d{17}$/.test(input)) {
    return isSteamId64(input) ? { kind: "steamid64", steamId64: input } : { kind: "invalid", reason: "That 17-digit number is not a valid individual SteamID64." };
  }

  const s2 = /^STEAM_[0-5]:([01]):(\d{1,10})$/i.exec(input);
  if (s2) {
    const a = BigInt(s2[2]) * 2n + BigInt(s2[1]);
    if (a <= 0n || a > MAX_ACCOUNT) return { kind: "invalid", reason: "SteamID2 account number is out of range." };
    return { kind: "steamid64", steamId64: accountIdToSteamId64(a) };
  }

  const s3 = /^\[?U:1:(\d{1,10})\]?$/i.exec(input);
  if (s3) {
    const a = BigInt(s3[1]);
    if (a <= 0n || a > MAX_ACCOUNT) return { kind: "invalid", reason: "SteamID3 account number is out of range." };
    return { kind: "steamid64", steamId64: accountIdToSteamId64(a) };
  }

  // URL forms: strictly text-matched against the one allowed host. Never fetched.
  const url = /^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(profiles|id)\/([^/?#\s]+)\/?(?:[?#].*)?$/i.exec(input);
  if (url) {
    const seg = url[2];
    if (url[1].toLowerCase() === "profiles") {
      if (isSteamId64(seg)) return { kind: "steamid64", steamId64: seg };
      const inner = /^\[U:1:(\d{1,10})\]$/i.exec(decodeSafe(seg));
      if (inner) return parseSteamInput(`[U:1:${inner[1]}]`);
      return { kind: "invalid", reason: "That profile URL does not contain a valid SteamID64." };
    }
    return VANITY_RE.test(seg) ? { kind: "vanity", vanity: seg } : { kind: "invalid", reason: "That custom URL name contains unsupported characters." };
  }

  if (/^(?:https?:\/\/|www\.)/i.test(input) || input.includes("/")) {
    return { kind: "invalid", reason: "Only steamcommunity.com profile links are accepted." };
  }

  if (opts.allowBareVanity && VANITY_RE.test(input)) return { kind: "vanity", vanity: input };
  return { kind: "invalid", reason: "Not a recognised Steam profile URL, custom URL or SteamID." };
}

function decodeSafe(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}
