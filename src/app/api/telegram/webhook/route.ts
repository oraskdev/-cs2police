import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { flag } from "@/lib/settings";
import { telegramReply } from "@/lib/distribution";
import { db } from "@/lib/db";
import { hmac, safeEqual } from "@/lib/crypto";
import { providerFetch } from "@/lib/usage";

/** Telegram webhook: opt-in subscriptions only. Authenticated by the secret token header set at registration. */
export async function POST(req: NextRequest) {
  const token = env.telegramBotToken;
  if (!token || !(await flag("flag.telegram"))) return new Response("Not found", { status: 404 });
  if (!safeEqual(req.headers.get("x-telegram-bot-api-secret-token") ?? "", hmac("telegram-webhook", "tg").slice(0, 48))) return new Response("forbidden", { status: 403 });
  const u = (await req.json().catch(() => null)) as { message?: { chat?: { id?: number }; text?: string } } | null;
  const chat = u?.message?.chat?.id;
  if (!chat || typeof u?.message?.text !== "string") return Response.json({ ok: true });
  const r = telegramReply(u.message.text);
  const key = "telegram.subscribers";
  if (r.action) {
    const cur = ((await db.setting.findUnique({ where: { key } }))?.value as number[] | undefined) ?? [];
    const next = r.action === "subscribe" ? [...new Set([...cur, chat])].slice(-5000) : cur.filter((c) => c !== chat);
    await db.setting.upsert({ where: { key }, create: { key, value: next }, update: { value: next } });
  }
  await providerFetch("telegram", `https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text: r.reply, disable_web_page_preview: true }) }, { retries: 0 }).catch(() => {});
  return Response.json({ ok: true });
}
