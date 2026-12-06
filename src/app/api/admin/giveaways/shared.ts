import { revalidatePath } from "next/cache";
import { clientIp, type Auth } from "@/lib/session";
import { ipHash } from "@/lib/crypto";
import type { Actor } from "@/lib/giveaway";

export async function actorOf(auth: Auth): Promise<Actor> {
  return { id: auth.user.id, role: auth.user.role, ipHash: ipHash(await clientIp()) };
}

/** The announcement bar lives in the cached public layout, so a giveaway change re-renders every public page. */
export function refreshPublic() {
  revalidatePath("/", "layout");
}
