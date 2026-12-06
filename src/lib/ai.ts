import { env } from "./env";
import { providerFetch } from "./usage";

/** LLM adapter (Anthropic Messages API). Used only for drafting; output always passes a source-backed gate. */
export function aiAvailable(): boolean {
  return !!env.anthropicApiKey;
}

export async function aiComplete(system: string, user: string, maxTokens = 1500): Promise<string> {
  const key = env.anthropicApiKey;
  if (!key) throw new Error("ANTHROPIC_API_KEY is not configured");
  const res = await providerFetch("anthropic", "https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.AI_MODEL || "claude-sonnet-5-5", max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
  }, { timeoutMs: 90_000, retries: 1 });
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`anthropic: ${j.error?.message ?? res.status}`);
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim();
}
