import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";

// The newsroom can supply a chart for a story without resubmitting a failed job.
async function editorialCover(slug: string, type: string) {
  const images = join(process.cwd(), "public/news-images");
  try {
    return await readFile(join(images, "editorial", slug + ".webp"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return readFile(join(images, "fallback-" + type + ".webp"));
  }
}

// Read-only delivery. Neither readers nor crawlers can initiate paid generation.
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const slug = /^([a-z0-9-]+)\.webp$/.exec((await ctx.params).slug)?.[1];
  if (!slug) return new Response(null, { status: 404 });
  const item = await db.contentItem.findUnique({
    where: { type_slug_locale: { type: "NEWS", slug, locale: "en" } },
    select: { status: true, category: true },
  });
  if (item?.status !== "PUBLISHED") return new Response(null, { status: 404 });
  const art = await db.newsImage.findUnique({ where: { slug }, select: { webp: true } });
  const type = item.category === "tournament-news" ? "event" : item.category === "patch-notes" ? "update" : "news";
  const source = art?.webp ?? await editorialCover(slug, type);
  const thumb = new URL(req.url).searchParams.get("thumb") === "1";
  const bytes = thumb ? await sharp(source).resize(480, 270).webp({ quality: 81 }).toBuffer() : source;
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "image/webp", "Cache-Control": art ? "public, max-age=86400" : "public, max-age=60",
  } });
}
