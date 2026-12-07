import { createPublicKey, verify } from "node:crypto";
import { env } from "./env";
import { lookup } from "./lookup";
import { REPORT_REASONS } from "./cases";

/** Discord interaction signature (Ed25519) verification. */
export function verifyDiscord(body: string, signature: string | null, timestamp: string | null, publicKeyHex: string | undefined): boolean {
  if (!signature || !timestamp || !publicKeyHex || !/^[0-9a-f]{64}$/i.test(publicKeyHex) || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  try {
    const key = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(publicKeyHex, "hex")]), format: "der", type: "spki" });
    return verify(null, Buffer.from(timestamp + body), key, Buffer.from(signature, "hex"));
  } catch { return false; }
}

/** Slash command definitions (registered with Discord by scripts/register-discord.ts). */
export const DISCORD_COMMANDS = [
  { name: "steamcheck", description: "Public Steam profile and ban summary (from the Steam Web API)", options: [{ type: 3, name: "profile", description: "Steam profile URL or SteamID64", required: true }] },
  { name: "report", description: "Get a private link to prepare a CS2 report you submit yourself", options: [{ type: 3, name: "profile", description: "Steam profile URL or SteamID64", required: true }] },
  { name: "edpi", description: "Calculate eDPI and cm/360", options: [{ type: 4, name: "dpi", description: "Mouse DPI", required: true }, { type: 10, name: "sens", description: "CS2 sensitivity", required: true }] },
  { name: "tools", description: "Links to popular CS2Police tools" },
];

type Opt = { name: string; value: string | number };

/** Pure command handler. All replies are ephemeral (flags: 64): no public accusations in channels. */
export async function discordCommand(name: string, options: Opt[]): Promise<{ content: string; flags: number }> {
  const o = env.origin;
  const get = (n: string) => options.find((x) => x.name === n)?.value;
  const eph = (content: string) => ({ content: content.slice(0, 1900), flags: 64 });
  if (name === "edpi") {
    const dpi = Number(get("dpi")), sens = Number(get("sens"));
    if (!(dpi > 0) || !(sens > 0) || dpi > 100000 || sens > 100) return eph("Enter a positive DPI and sensitivity.");
    const cm = (360 / (dpi * 0.022 * sens)) * 2.54;
    return eph(`eDPI: **${Math.round(dpi * sens * 100) / 100}** · ${cm.toFixed(1)} cm/360\nMore: ${o}/edpi-calculator?utm_source=discord&utm_medium=bot`);
  }
  if (name === "tools") return eph(`Popular tools:\n• Report assistant: ${o}/report-simulation\n• VAC ban checker: ${o}/vac-ban-checker\n• Crosshair generator: ${o}/cs2-crosshair-generator\n• Sensitivity converter: ${o}/cs2-sensitivity-converter\n• All tools: ${o}/tools`);
  if (name === "steamcheck" || name === "report") {
    const r = await lookup(String(get("profile") ?? ""));
    if (!r.ok) return eph(r.error);
    if (name === "report") return eph(`Prepare your private case here (only you see it): ${o}/report-simulation?id=${r.steamId}&utm_source=discord&utm_medium=bot\nCategories: ${Object.values(REPORT_REASONS).join(", ")}.\nCS2Police never submits reports — you submit it yourself in Steam or in-game, and no outcome is promised.`);
    const p = r.profile;
    if (!p.summary || !p.bans) return eph(`Steam data is unavailable for ${r.steamId} right now. Nothing is shown rather than guessing.`);
    return eph(`**${p.summary.personaName}** (${r.steamId})\nVAC bans on record: ${p.bans.numberOfVacBans} · Game bans on record: ${p.bans.numberOfGameBans} · Community ban: ${p.bans.communityBanned ? "yes" : "no"}\nFetched ${p.fetchedAt.slice(0, 16).replace("T", " ")} UTC from the Steam Web API. Bans are account-wide and Steam does not disclose the game. This is not an accusation.\n${o}/lookup/${r.steamId}`);
  }
  return eph("Unknown command.");
}

/** Telegram: opt-in only. /start subscribes the chat to updates, /stop unsubscribes. */
export function telegramReply(text: string): { reply: string; action: "subscribe" | "unsubscribe" | null } {
  const t = text.trim().toLowerCase();
  if (t.startsWith("/start")) return { reply: "You are subscribed to CS2Police update posts (official CS2 patch summaries). Send /stop at any time to unsubscribe. We never send direct marketing.", action: "subscribe" };
  if (t.startsWith("/stop")) return { reply: "You are unsubscribed. No further messages will be sent.", action: "unsubscribe" };
  return { reply: `CS2Police tools: ${env.origin}/tools\nCommands: /start to subscribe to update posts, /stop to unsubscribe.`, action: null };
}
