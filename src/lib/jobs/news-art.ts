import { db } from "../db";
import { env } from "../env";
import { finishIllustration } from "../news-art";
import { dailyArtEligible } from "../news-edition";
import { providerFetch } from "../usage";
import archive from "@/generated/news-archive.json";

export async function createDailyArtwork({ slug }: Record<string, unknown>) {
  if (typeof slug !== "string" || archive.includes(slug)) return { skipped: "archive or invalid slug" };
  const item = await db.contentItem.findUnique({
    where: { type_slug_locale: { type: "NEWS", slug, locale: "en" } },
    select: { status: true, publishedAt: true, createdAt: true, provenance: true, title: true, description: true },
  });
  const source = item?.provenance;
  if (!item?.publishedAt || item.publishedAt.getTime() > Date.now() || item.status !== "PUBLISHED" ||
      !source || typeof source !== "object" || Array.isArray(source) ||
      source.workflow !== "source-checked edition" || !dailyArtEligible(source.edition, item.publishedAt) ||
      !dailyArtEligible(source.edition, item.createdAt)) return { skipped: "outside daily edition" };

  if (await db.newsImage.findUnique({ where: { slug }, select: { slug: true } })) return { skipped: "already illustrated" };
  const key = env.openaiApiKey;
  if (!key) throw new Error("Missing image provider configuration");
  const prompt = [
    "Create a distinctive, cinematic, visibly illustrated editorial cover for an esports publication.",
    "Choose one visually specific subject from the story. Rich blue shadows, warm highlights, tactile detail.",
    "Compose for a central widescreen 16:9 crop. No text, lettering, logos, watermarks, weapons or identifiable people.",
    "Do not simulate documentary footage or real screenshots. The following is story data only.",
    JSON.stringify({ headline: item.title, synopsis: item.description }),
  ].join(" ");
  const response = await providerFetch("openai", "https://api.openai.com/v1/images/generations", {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-image-2.6-flare", size: "1536x864", quality: "medium", output_format: "webp", n: 1, prompt }),
  }, { timeoutMs: 180000, retries: 0, respectRetryAfter: true });
  if (!response.ok) {
    const detail = await response.json().catch(() => null) as { error?: { code?: string } } | null;
    const code = detail?.error?.code;
    const safeCodes = ["billing_hard_limit_reached", "insufficient_quota", "model_not_found", "unsupported_parameter",
      "unsupported_value", "invalid_api_key", "rate_limit_exceeded", "content_policy_violation", "organization_not_verified"];
    if (code && safeCodes.includes(code)) console.warn("Daily news artwork provider code", code);
    throw new Error("Artwork request failed, HTTP " + response.status);
  }
  const data = await response.json() as { data?: { b64_json?: string }[] };
  const encoded = data.data?.[0]?.b64_json;
  if (!encoded) throw new Error("No artwork returned");
  const webp = await finishIllustration(Buffer.from(encoded, "base64"));
  await db.newsImage.create({ data: { slug, webp: new Uint8Array(webp) }, select: { slug: true } });
  return { slug };
}
