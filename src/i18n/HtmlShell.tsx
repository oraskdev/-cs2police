"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LOCALE_INFO, localeFromPath } from "./config";

/**
 * <html> with the right lang and dir for the current URL. The locale is a function of the path (/es/…, /ar/…), so
 * this works for statically generated pages without reading request headers (which would make every page
 * dynamic). Server-rendered HTML already carries the correct attributes.
 */
export function HtmlShell({ className, children }: { className: string; children: ReactNode }) {
  const info = LOCALE_INFO[localeFromPath(usePathname())];
  return (
    <html lang={info.htmlLang} dir={info.dir === "rtl" ? "rtl" : undefined} className={className}>
      {children}
    </html>
  );
}

export function SkipLink() {
  const info = LOCALE_INFO[localeFromPath(usePathname())];
  return <a href="#main" className="skip-link">{info.skip}</a>;
}
