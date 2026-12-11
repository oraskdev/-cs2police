import { join } from "node:path";
import sharp from "sharp";

/** Use the same approved brand asset for the archive and future editions. */
export async function finishIllustration(source: Buffer) {
  return sharp(source)
    .resize(1280, 720, { fit: "cover" })
    .composite([{ input: join(process.cwd(), "public/brand/news-watermark.png"), left: 1018, top: 637 }])
    .webp({ quality: 86 })
    .toBuffer();
}
