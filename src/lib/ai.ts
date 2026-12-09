import { env } from "./env";
import { providerFetch } from "./usage";

/** LLM adapter (Anthropic Messages API). Used only for drafting; output always passes a source-backed gate. */
export function aiAvailable(): boolean {
  return !!(env.anthropicApiKey || env.openaiApiKey);
}

export async function aiComplete(system: string, user: string, maxTokens = 1500): Promise<string> {
  const key = env.anthropicApiKey;
  if (!key) return openaiComplete(system,user,maxTokens);
  try { return await anthropicComplete(key,system,user,maxTokens); } catch(e) { if (!env.openaiApiKey) throw e; return openaiComplete(system,user,maxTokens); }
}
async function anthropicComplete(key:string,system:string,user:string,maxTokens:number):Promise<string>{
  const res = await providerFetch("anthropic", "https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.AI_MODEL || "claude-sonnet-5-5", max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
  }, { timeoutMs: 90_000, retries: 1 });
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`anthropic: ${j.error?.message ?? res.status}`);
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim();
}

/** Server-side fallback, no credentials or prompts in logs. */
async function openaiComplete(system:string,user:string,maxTokens:number):Promise<string>{
 const key=env.openaiApiKey;if(!key)throw new Error("No AI provider configured");
 const r=await providerFetch("openai","https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model:process.env.OPENAI_MODEL||"gpt-4.1-mini",instructions:system,input:user,max_output_tokens:Math.max(128,Math.min(4000,maxTokens)),store:false})},{timeoutMs:45000,retries:0});
 if(!r.ok)throw new Error("OpenAI request failed: HTTP "+r.status);
 const j=await r.json() as {output?:{content?:{type:string;text?:string}[]}[]};const result=(j.output??[]).flatMap(x=>x.content??[]).filter(x=>x.type==="output_text").map(x=>x.text??"").join("").trim();if(!result)throw new Error("OpenAI returned no text");return result;
}
