/**
 * Registers the global slash commands and points the Discord application at this site's interactions endpoint.
 * Usage: DISCORD_BOT_TOKEN=… tsx scripts/register-discord.ts [origin]
 * The bot token is only needed for this one-off setup; the running app needs DISCORD_PUBLIC_KEY only.
 */
import { DISCORD_COMMANDS } from "../src/lib/distribution";

const token = process.env.DISCORD_BOT_TOKEN;
const origin = (process.argv[2] ?? "https://cs2police.com").replace(/\/$/, "");
if (!token) { console.error("DISCORD_BOT_TOKEN is required"); process.exit(1); }
const api = (path: string, init: RequestInit = {}) => fetch(`https://discord.com/api/v10${path}`, { ...init, headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" } });

async function main() {
const app = (await (await api("/applications/@me")).json()) as { id: string; name: string };
const cmds = await api(`/applications/${app.id}/commands`, { method: "PUT", body: JSON.stringify(DISCORD_COMMANDS) });
console.log(`commands: HTTP ${cmds.status}`, ((await cmds.json()) as { name?: string }[]).map?.((c) => c.name) ?? "");
// Discord sends a signed PING to the URL before accepting it, so the app must already be deployed with the public key.
const ep = await api("/applications/@me", { method: "PATCH", body: JSON.stringify({ interactions_endpoint_url: `${origin}/api/discord/interactions`, description: "Independent CS2 toolkit: public Steam profile checks, report preparation you submit yourself, and calculators. Replies are private to you. Never automates reports." }) });
const body = (await ep.json()) as { interactions_endpoint_url?: string; message?: string; errors?: unknown };
console.log(`endpoint: HTTP ${ep.status}`, body.interactions_endpoint_url ?? body.message, body.errors ? JSON.stringify(body.errors).slice(0, 300) : "");
console.log(`invite: https://discord.com/oauth2/authorize?client_id=${app.id}&scope=applications.commands`);
}
main().catch((e) => { console.error(e); process.exit(1); });
