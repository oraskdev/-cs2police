/**
 * Release-blocking secret scan over tracked + untracked-not-ignored files.
 * Fails on high-confidence credential patterns and on any committed .env file.
 */
import { execSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";

const files = execSync("git ls-files --cached --others --exclude-standard", { encoding: "utf8" }).split("\n").filter(Boolean);
const RULES: [string, RegExp][] = [
  ["Anthropic key", /sk-ant-[A-Za-z0-9_-]{20,}/],
  ["Resend key", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/],
  ["Render key", /\brnd_[A-Za-z0-9]{24,}/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ["AWS key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Private key block", /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["Stripe-style live key", /\bsk_live_[A-Za-z0-9]{16,}/],
  ["Postgres URL with password", /postgres(ql)?:\/\/[^:\s"'`]+:(?!cs2@|\$\{|<|password@|PASSWORD@|user:)[^@\s"'`]{12,}@(?!localhost|127\.0\.0\.1)/],
  ["Assigned secret literal", /\b(STEAM_API_KEY|NOWPAYMENTS_API_KEY|NOWPAYMENTS_IPN_SECRET|SESSION_SECRET|ENCRYPTION_KEY|SPACESHIP_API_SECRET|SPACESHIP_API_KEY|RESEND_API_KEY|ANTHROPIC_API_KEY|RENDER_API_KEY|TELEGRAM_BOT_TOKEN)\s*[=:]\s*["']?(?!test-|ci-only-|change-me|your-|example|placeholder|<|\$|process\.|env\.|opt\(|req\(|s\()[A-Za-z0-9+/_\-]{20,}/],
];
const SKIP = /^(package-lock\.json|node_modules\/|\.next\/|public\/.*\.(png|jpg|webp|ico|woff2?)|docs\/screenshots\/|extension\/.*\.png)/;
let bad = 0;
for (const f of files) {
  if (/(^|\/)\.env(\.(?!example$)[^/]*)?$/.test(f)) { console.error(`FAIL ${f}: environment file must not be committed`); bad++; continue; }
  if (SKIP.test(f)) continue;
  try { const st = statSync(f); if (st.isDirectory() || st.size > 2_000_000) continue; } catch { continue; }
  const text = readFileSync(f, "utf8");
  text.split("\n").forEach((line, i) => {
    for (const [name, re] of RULES) if (re.test(line)) { console.error(`FAIL ${f}:${i + 1}: ${name}`); bad++; }
  });
}
console.log(`secret-scan: ${files.length} files scanned, ${bad} finding(s)`);
process.exit(bad ? 1 : 0);
