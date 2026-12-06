/** Builds the plain-text report a user pastes into Steam's own report form. Pure, so it is unit-tested. */
export const REASON_LABEL: Record<string, string> = {
  aim_hacking: "aim hacking",
  wall_hacking: "wall hacking",
  other_hacking: "other cheat software",
  griefing: "griefing",
  abusive_comms: "abusive communications or profile",
};

const clean = (s: string | null | undefined, max: number) => (s ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, max);

export function buildReportText(i: { steamId: string; name?: string | null; reason: string; matchContext?: string | null; evidence?: string | null }): string {
  const lines = [`Counter-Strike 2 report: suspected ${REASON_LABEL[i.reason] ?? "rule violation"}.`];
  const name = clean(i.name, 64);
  lines.push(`Player: ${name ? `${name} ` : ""}(SteamID64 ${i.steamId})`);
  const ctx = clean(i.matchContext, 600), ev = clean(i.evidence, 1500);
  if (ctx) lines.push(`Match: ${ctx}`);
  if (ev) lines.push(`What I saw: ${ev}`);
  return lines.join("\n");
}

export const steamProfileUrl = (steamId: string) => `https://steamcommunity.com/profiles/${steamId}`;
/** Opens the same profile inside the Steam desktop app, where the user is already signed in. */
export const steamAppUrl = (steamId: string) => `steam://openurl/${steamProfileUrl(steamId)}`;

// ——— In-game chat line: tell the lobby you reported, without naming anyone ———
// The line never contains the reported player's name or SteamID: a chat message is public to the match, and an
// accusation there helps nobody. It is plain ASCII with no quotes or semicolons so it is safe inside a console command.
export const CHAT_BIND_KEYS = ["F5", "F6", "F7", "F8", "F9", "F10", "F11"] as const;
export type ChatBindKey = (typeof CHAT_BIND_KEYS)[number];

export function chatLine(reason: string): string {
  const why = REASON_LABEL[reason];
  return `Reported a player${why ? ` for ${why}` : ""} with CS2Police.com - Play fair. Fight cheaters.`;
}
/** Paste into the CS2 console: sends the line to all chat once. */
export const chatSayCommand = (reason: string) => `say "${chatLine(reason)}"`;
/** Paste into the console (or autoexec.cfg) once: afterwards one key press sends the line. */
export const chatBindCommand = (reason: string, key: ChatBindKey = "F8") => `bind "${key}" "say ${chatLine(reason)}"`;

// ——— Hand-off to the CS2Police browser extension ———
// The Steam profile link carries the reason and the report text in a URL fragment. Fragments are never sent to a
// server; without the extension the link is an ordinary profile link. The extension fills Steam's form and the
// user presses Submit themselves.
export function reportHandoffFragment(reason: string, text: string): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ r: reason, t: text.slice(0, 2500) }));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return `cs2p=${btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}
export const steamReportUrl = (steamId: string, reason: string, text: string) => `${steamProfileUrl(steamId)}#${reportHandoffFragment(reason, text)}`;
