import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { flag } from "@/lib/settings";
import { discordCommand, verifyDiscord } from "@/lib/distribution";
import { db } from "@/lib/db";

/** Discord slash-command webhook. 404 until the application public key is configured; `flag.discord` is the kill switch. */
export async function POST(req: NextRequest) {
  if (!env.discordPublicKey || !(await flag("flag.discord"))) return new Response("Not found", { status: 404 });
  const raw = await req.text();
  if (!verifyDiscord(raw, req.headers.get("x-signature-ed25519"), req.headers.get("x-signature-timestamp"), env.discordPublicKey)) return new Response("invalid request signature", { status: 401 });
  const i = JSON.parse(raw) as { type: number; data?: { name: string; options?: { name: string; value: string | number }[] } };
  if (i.type === 1) return Response.json({ type: 1 });
  if (i.type === 2 && i.data) {
    await db.event.create({ data: { name: "discord_command", tool: i.data.name.slice(0, 40) } }).catch(() => {});
    return Response.json({ type: 4, data: await discordCommand(i.data.name, i.data.options ?? []) });
  }
  return new Response("unsupported", { status: 400 });
}
