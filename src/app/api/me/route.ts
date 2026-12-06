import { getAuth } from "@/lib/session";
import { json } from "@/lib/http";

export async function GET() {
  const a = await getAuth();
  return json({ user: a ? { name: a.user.personaName, avatar: a.user.avatarUrl, staff: a.user.role !== "USER", steamId: a.user.steamId } : null });
}
