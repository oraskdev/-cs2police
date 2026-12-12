import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { LOCALES, LOCALE_INFO, PREFIXED_LOCALES, dirOf, localeFromPath, stripLocale } from "@/i18n/config";
import { LOCALIZED_PATHS, localHref, localizedPath, switchHref } from "@/i18n/pages";
import { makeT } from "@/i18n/t";
import { overlay, staleKeys } from "@/i18n/overlay";
import { checkTranslations } from "@/i18n/check";
import { hasPage } from "@/i18n/content";
import { buildLocalizedMeta, hreflangCluster, withAlternatesSync } from "@/lib/i18n-seo";
import { pageMeta } from "@/lib/seo";
import { proxy } from "@/proxy";
import { HtmlShell } from "@/i18n/HtmlShell";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const O = "http://localhost:3000";

describe("locale config and URL helpers", () => {
  it("provides the local archive linked from every translated story", () => {
    for (const locale of PREFIXED_LOCALES) {
      if (LOCALIZED_PATHS.some((path) => path.startsWith("/news/") && hasPage(locale, path))) {
        expect(hasPage(locale, "/news"), locale).toBe(true);
      }
    }
  });

  it("detects the locale from public and internal paths", () => {
    expect(localeFromPath("/")).toBe("en");
    expect(localeFromPath("/report-now")).toBe("en");
    expect(localeFromPath("/es")).toBe("es");
    expect(localeFromPath("/tr/report-now")).toBe("tr");
    expect(localeFromPath("/intl/ar/tools")).toBe("ar");
    // A path that merely starts with locale letters is English.
    expect(localeFromPath("/esports")).toBe("en");
    expect(localeFromPath("/trust")).toBe("en");
    expect(stripLocale("/de/tools/aim-academy")).toBe("/tools/aim-academy");
    expect(stripLocale("/de")).toBe("/");
  });

  it("marks exactly Hebrew and Arabic as right-to-left", () => {
    expect(LOCALES.filter((l) => dirOf(l) === "rtl")).toEqual(["he", "ar"]);
    expect(LOCALE_INFO.zh.htmlLang).toBe("zh-Hans");
    expect(LOCALE_INFO.en.htmlLang).toBe("en");
  });

  it("maps switcher targets to the same page when translated, otherwise the locale home", () => {
    const available = { tr: ["/", "/report-now", "/tools"], es: ["/"] } as const;
    expect(switchHref("/report-now", "tr", available)).toBe("/tr/report-now");
    expect(switchHref("/report-now", "es", available)).toBe("/es");
    expect(switchHref("/tr/report-now", "es", available)).toBe("/es");
    expect(switchHref("/tr/report-now", "en", available)).toBe("/report-now");
    expect(switchHref("/tr", "en", available)).toBe("/");
    expect(switchHref("/news/some-article", "en", available)).toBe("/news/some-article");
    expect(switchHref("/news/some-article", "tr", available)).toBe("/tr");
    expect(switchHref("/report-now?id=1#x", "tr", available)).toBe("/tr/report-now");
  });

  it("keeps in-page links inside the locale only where a translation exists", () => {
    expect(localHref("tr", "/report-now", ["/report-now"])).toBe("/tr/report-now");
    expect(localHref("tr", "/vac-ban-checker?q=1", ["/vac-ban-checker"])).toBe("/tr/vac-ban-checker?q=1");
    expect(localHref("tr", "/news", ["/report-now"])).toBe("/news");
    expect(localHref("en", "/report-now", ["/report-now"])).toBe("/report-now");
    expect(localHref("tr", "https://steamcommunity.com", [])).toBe("https://steamcommunity.com");
    expect(localizedPath("es", "/")).toBe("/es");
    expect(localizedPath("en", "/tools")).toBe("/tools");
  });
});

describe("translation helpers", () => {
  it("t() falls back to the English default and interpolates", () => {
    const en = makeT(null);
    expect(en("dir.count", "{shown} of {total} tools", { shown: 3, total: 9 })).toBe("3 of 9 tools");
    const tr = makeT({ "dir.count": "{total} araçtan {shown}" });
    expect(tr("dir.count", "{shown} of {total} tools", { shown: 3, total: 9 })).toBe("9 araçtan 3");
    expect(tr("missing.key", "English")).toBe("English");
  });

  it("overlay reports missing and stale keys", () => {
    const en = { a: "A", b: ["x", "y"], c: { d: "D" } };
    const { value, coverage } = overlay(en, { a: "a", b: ["x2"], c: {} });
    expect(value).toEqual({ a: "a", b: ["x2", "y"], c: { d: "D" } });
    expect(coverage.total).toBe(4);
    expect(coverage.translated).toBe(2);
    expect(coverage.missing.sort()).toEqual(["b[1]", "c.d"]);
    expect(staleKeys(en, { a: "a", z: "old" })).toEqual(["z"]);
  });

  it("message catalogs and page translations are complete (same check as CI)", () => {
    expect(checkTranslations()).toEqual([]);
  });

  it("every locale has at least the home page; Turkish covers every localized page", () => {
    for (const l of PREFIXED_LOCALES) expect(hasPage(l, "/")).toBe(true);
    for (const p of LOCALIZED_PATHS) expect(hasPage("tr", p)).toBe(true);
  });
});

describe("hreflang and canonicals", () => {
  const page = { locale: "tr" as const, path: "/report-now", title: "Başlık", description: "Açıklama" };

  it("a reviewed translation is indexable with a self canonical and a reciprocal cluster", () => {
    const m = buildLocalizedMeta(page, ["tr", "es"]);
    expect(m.alternates?.canonical).toBe(`${O}/tr/report-now`);
    expect(m.alternates?.languages).toEqual({ en: `${O}/report-now`, tr: `${O}/tr/report-now`, es: `${O}/es/report-now`, "x-default": `${O}/report-now` });
    expect(m.robots).toMatchObject({ index: true, follow: true });
    expect(m.openGraph).toMatchObject({ locale: "tr_TR", url: `${O}/tr/report-now` });
    expect(m.title).toBe("Başlık");
  });

  it("a machine translation is noindex,follow with no hreflang", () => {
    const m = buildLocalizedMeta(page, []);
    expect(m.alternates).toEqual({ canonical: `${O}/tr/report-now` });
    expect(m.robots).toEqual({ index: false, follow: true });
  });

  it("uses region-neutral hreflang codes", () => {
    expect(hreflangCluster("/", ["pt", "zh", "he"])).toEqual({ en: O, pt: `${O}/pt`, "zh-Hans": `${O}/zh`, he: `${O}/he`, "x-default": O });
  });

  it("English metadata is unchanged while nothing is reviewed, and noindex pages never gain hreflang", () => {
    const meta = pageMeta({ title: "T", description: "D", path: "/report-now" });
    expect(withAlternatesSync(meta, "/report-now", [])).toBe(meta);
    const priv = pageMeta({ title: "T", description: "D", path: "/report-now", noindex: true });
    expect(withAlternatesSync(priv, "/report-now", ["tr"])).toBe(priv);
    const withTr = withAlternatesSync(meta, "/report-now", ["tr"]);
    expect(withTr.alternates?.canonical).toBe(`${O}/report-now`);
    expect(withTr.alternates?.languages).toEqual({ en: `${O}/report-now`, tr: `${O}/tr/report-now`, "x-default": `${O}/report-now` });
  });

  it("English canonicals of localized pages are unchanged (snapshot)", () => {
    const snap = Object.fromEntries(["/", "/report-now", "/tools", "/steam-profile-checker", "/tools/player-steam", "/guides/how-to-report-a-cheater-in-cs2"].map((p) => {
      const m = withAlternatesSync(pageMeta({ title: "T", description: "D", path: p }), p, []);
      return [p, m.alternates];
    }));
    expect(snap).toMatchInlineSnapshot(`
      {
        "/": {
          "canonical": "http://localhost:3000",
          "languages": {
            "en": "http://localhost:3000",
            "x-default": "http://localhost:3000",
          },
        },
        "/guides/how-to-report-a-cheater-in-cs2": {
          "canonical": "http://localhost:3000/guides/how-to-report-a-cheater-in-cs2",
          "languages": {
            "en": "http://localhost:3000/guides/how-to-report-a-cheater-in-cs2",
            "x-default": "http://localhost:3000/guides/how-to-report-a-cheater-in-cs2",
          },
        },
        "/report-now": {
          "canonical": "http://localhost:3000/report-now",
          "languages": {
            "en": "http://localhost:3000/report-now",
            "x-default": "http://localhost:3000/report-now",
          },
        },
        "/steam-profile-checker": {
          "canonical": "http://localhost:3000/steam-profile-checker",
          "languages": {
            "en": "http://localhost:3000/steam-profile-checker",
            "x-default": "http://localhost:3000/steam-profile-checker",
          },
        },
        "/tools": {
          "canonical": "http://localhost:3000/tools",
          "languages": {
            "en": "http://localhost:3000/tools",
            "x-default": "http://localhost:3000/tools",
          },
        },
        "/tools/player-steam": {
          "canonical": "http://localhost:3000/tools/player-steam",
          "languages": {
            "en": "http://localhost:3000/tools/player-steam",
            "x-default": "http://localhost:3000/tools/player-steam",
          },
        },
      }
    `);
  });
});

describe("<html> lang and dir", () => {
  const html = (p: string) => {
    pathname = p;
    // Only the opening tag matters here; React adds an empty <head> inside a bare <html>.
    return renderToStaticMarkup(createElement(HtmlShell as (p: { className: string; children?: null }) => ReturnType<typeof HtmlShell>, { className: "x" })).split(">")[0] + ">";
  };

  it("English pages keep lang=en with no dir attribute", () => {
    expect(html("/report-now")).toBe('<html lang="en" class="x">');
  });

  it("Arabic and Hebrew pages are rtl; other locales are ltr", () => {
    expect(html("/ar")).toBe('<html lang="ar" dir="rtl" class="x">');
    expect(html("/he/report-now")).toBe('<html lang="he" dir="rtl" class="x">');
    expect(html("/tr/tools")).toBe('<html lang="tr" class="x">');
    expect(html("/intl/zh")).toBe('<html lang="zh-Hans" class="x">');
  });
});

describe("proxy", () => {
  const run = (path: string, headers: Record<string, string> = {}) => proxy(new NextRequest(`${O}${path}`, { headers }));

  it("rewrites /{locale}/… to the internal route tree without redirecting", async () => {
    const r = await run("/es/report-now");
    expect(r.status).toBe(200);
    expect(r.headers.get("x-middleware-rewrite")).toBe(`${O}/intl/es/report-now`);
    expect(r.headers.get("location")).toBeNull();
    const home = await run("/ar");
    expect(home.headers.get("x-middleware-rewrite")).toBe(`${O}/intl/ar`);
  });

  it("does not rewrite English paths that start with locale letters", async () => {
    const r = await run("/esports");
    expect(r.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("never exposes the internal tree: /intl/… redirects permanently to the public URL", async () => {
    const r = await run("/intl/tr/tools");
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(`${O}/tr/tools`);
  });

  it("does not redirect by Accept-Language (bots and people get the URL they asked for)", async () => {
    const r = await run("/", { "accept-language": "tr-TR,tr;q=0.9", "user-agent": "Googlebot/2.1" });
    expect(r.status).toBe(200);
    expect(r.headers.get("location")).toBeNull();
    expect(r.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("still marks private routes noindex and no-store", async () => {
    for (const p of ["/admin/translations", "/dashboard", "/api/admin/translations"]) {
      const r = await run(p);
      expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow, noarchive");
      expect(r.headers.get("cache-control")).toBe("private, no-store");
    }
    const pub = await run("/tr/report-now");
    expect(pub.headers.get("x-robots-tag")).toBeNull();
    expect(pub.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });
});
