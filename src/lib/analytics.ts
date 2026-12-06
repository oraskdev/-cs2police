const BOT_RE = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|lighthouse|pingdom|uptime|curl|wget|python-requests|axios|node-fetch|go-http|scrapy|facebookexternalhit|whatsapp|telegram|discord|GPTBot|ChatGPT|OAI-SearchBot|ClaudeBot|Claude-User|PerplexityBot|Perplexity-User|Bytespider|CCBot|Amazonbot|Applebot|Google-Extended|bingpreview/i;

export function isBotUa(ua: string): boolean {
  return !ua || ua.length < 20 || BOT_RE.test(ua);
}

export function deviceFromWidth(w: number | undefined, ua: string): string {
  if (typeof w === "number" && w > 0) return w < 640 ? "mobile" : w < 1024 ? "tablet" : "desktop";
  return /Mobi|Android|iPhone/i.test(ua) ? "mobile" : "desktop";
}

const AI_HOSTS: Record<string, string> = {
  "chatgpt.com": "ChatGPT", "chat.openai.com": "ChatGPT", "perplexity.ai": "Perplexity", "www.perplexity.ai": "Perplexity",
  "gemini.google.com": "Gemini", "copilot.microsoft.com": "Copilot", "claude.ai": "Claude", "you.com": "You.com", "phind.com": "Phind", "www.phind.com": "Phind", "chat.deepseek.com": "DeepSeek", "grok.com": "Grok",
};

/** Identifiable AI-assistant referrals only. Most AI traffic arrives without a referrer, so this undercounts. */
export function aiReferrer(host: string | null, utmSource?: string | null): string | null {
  if (host && AI_HOSTS[host]) return AI_HOSTS[host];
  const u = (utmSource ?? "").toLowerCase();
  if (u.includes("chatgpt") || u.includes("openai")) return "ChatGPT";
  if (u.includes("perplexity")) return "Perplexity";
  if (u.includes("copilot")) return "Copilot";
  if (u.includes("gemini")) return "Gemini";
  if (u.includes("claude")) return "Claude";
  return null;
}

export function refHost(ref: string, ownOrigin: string): string | null {
  if (!ref) return null;
  try {
    const u = new URL(ref);
    if (u.origin === ownOrigin) return null;
    return u.hostname.toLowerCase().slice(0, 100);
  } catch { return null; }
}

export function channelFor(host: string | null, utmMedium?: string | null, utmSource?: string | null): string {
  const m = (utmMedium ?? "").toLowerCase();
  if (m) {
    if (/cpc|ppc|paid/.test(m)) return "paid";
    if (/email/.test(m)) return "email";
    if (/social/.test(m)) return "social";
    if (/discord|telegram|bot/.test(m)) return "community";
    if (/embed/.test(m)) return "embed";
    return m.slice(0, 30);
  }
  if (aiReferrer(host, utmSource)) return "ai";
  if (!host) return utmSource ? utmSource.toLowerCase().slice(0, 30) : "direct";
  if (/google\.|bing\.com|duckduckgo|yandex|baidu|ecosia|brave\.com|yahoo\./.test(host)) return "organic";
  if (/reddit|twitter|x\.com|t\.co|facebook|youtube|tiktok|vk\.com|instagram|discord|telegram|t\.me/.test(host)) return "social";
  return "referral";
}

/** Coarse country only (2-letter code) when a trusted edge header is present; never derived from stored IPs. */
export function countryFromHeaders(h: Headers): string | null {
  const c = h.get("cf-ipcountry") ?? h.get("x-vercel-ip-country") ?? h.get("x-country-code");
  return c && /^[A-Z]{2}$/.test(c) && c !== "XX" ? c : null;
}

export function cleanPath(p: string): string {
  const path = (p || "/").split("?")[0].split("#")[0].slice(0, 200);
  // Never record identifiers that appear in private URLs.
  return path
    .replace(/^\/lookup\/\d+/, "/lookup/[id]")
    .replace(/^\/cases\/[^/]+/, "/cases/[id]")
    .replace(/^\/admin\/users\/[^/]+/, "/admin/users/[id]")
    .replace(/^\/checkout\/[^/]+/, "/checkout/[id]");
}
