import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, json } from "@/lib/http";
import { renderMarkdown, wordCount } from "@/lib/content";

/** Renders markdown exactly as the public site does (sanitised). Read-only: nothing is stored. */
export const POST = adminRoute("content.read", async ({ req }) => {
  const b = await body(req, z.object({ body: z.string().max(100_000) }));
  return json({ html: renderMarkdown(b.body), words: wordCount(b.body) });
});
