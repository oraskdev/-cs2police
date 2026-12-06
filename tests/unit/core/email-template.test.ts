import { describe, expect, it } from "vitest";
import { renderEmailHtml } from "@/lib/email-template";

const base = { origin: "https://cs2police.com", kind: "notification" as const };

describe("branded email template", () => {
  it("turns the first link line into a labelled button and keeps the raw link as a fallback", () => {
    const html = renderEmailHtml({ ...base, subject: "Confirm your email address for CS2Police", text: "Hello.\n\nConfirm it by opening this link within 24 hours:\nhttps://cs2police.com/verify?t=abc&x=1\n\nIf this was not you, ignore this message." });
    expect(html).toContain("Confirm email address");
    expect(html.match(/href="https:\/\/cs2police\.com\/verify\?t=abc&amp;x=1"/g)?.length).toBe(2);
    expect(html).toContain("Play Fair. Fight Cheaters.");
    expect(html).toContain("Manage notifications");
  });

  it("escapes HTML in the subject and body", () => {
    const html = renderEmailHtml({ ...base, subject: "<script>alert(1)</script>", text: 'Hi <img src=x onerror=alert(1)> "quoted"' });
    expect(html).not.toContain("<script>alert(1)");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
  });

  it("uses the security footer and a reset label for security mail", () => {
    const html = renderEmailHtml({ origin: "https://cs2police.com", kind: "security", subject: "Reset your CS2Police admin password", text: "Use this link:\nhttps://cs2police.com/admin/reset?token=abc" });
    expect(html).toContain("Reset password");
    expect(html).toContain("Security notice");
    expect(html).not.toContain("Manage notifications");
  });

  it("links inline URLs without swallowing trailing punctuation", () => {
    const html = renderEmailHtml({ ...base, subject: "Update", text: "See https://cs2police.com/dashboard." });
    expect(html).toContain('href="https://cs2police.com/dashboard"');
  });
});
