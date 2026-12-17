import { getMember } from "@/lib/session";
import { json } from "@/lib/http";

export async function GET() {
  const a = await getMember();
  return json({ user: a ? { name: a.user.personaName, avatar: a.user.avatarUrl, staff: a.user.role !== "USER", steamId: a.user.emailLogin ? null : a.user.steamId } : null });
}
