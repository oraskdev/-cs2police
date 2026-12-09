import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { clientIp, getAuth } from "@/lib/session";
import { ipHash } from "@/lib/crypto";
import { countUse, downloadText } from "@/lib/config-library/server";

/** Plain-text .cfg download of an approved library config. Counted once per visitor per day. */
export const GET = route<{ slug: string }>(async (_req, { slug }) => {
  const d = await downloadText(slug);
  if (!d) return new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } });
  const auth = await getAuth();
  await countUse(slug, "download", auth ? `u:${auth.user.id}` : `ip:${ipHash(await clientIp())}`);
  return new NextResponse(d.text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${d.filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
});
