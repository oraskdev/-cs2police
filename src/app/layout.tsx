import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { env } from "@/lib/env";
import { SITE_NAME, TAGLINE } from "@/lib/seo";
import { Beacon } from "@/components/Beacon";
import { ServiceWorker } from "@/components/pwa/ServiceWorker";
import { claritySnippet, googleTagSnippet } from "@/lib/gtag";
import { HtmlShell, SkipLink } from "@/i18n/HtmlShell";

// Keep the first rendered font on slow connections so wrapped text cannot move controls.
const chakra = Chakra_Petch({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-chakra", display: "optional" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "optional" });
const jb = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-jb", display: "optional", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(env.origin),
  title: { default: `${SITE_NAME} — ${TAGLINE}`, template: `%s | ${SITE_NAME}` },
  description: "Independent CS2 community toolkit: check Steam profiles and VAC bans, prepare a proper cheater report, and tune your settings with free CS2 tools.",
  applicationName: SITE_NAME,
  icons: { icon: { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" } },
  manifest: "/manifest.webmanifest",
  formatDetection: { telephone: false },
  verification: { google: env.googleVerification, other: env.bingVerification ? { "msvalidate.01": env.bingVerification } : undefined },
  alternates: { types: { "application/rss+xml": [{ url: "/news/rss.xml", title: "CS2Police news" }] } },
};

export const viewport: Viewport = { themeColor: "#0B111B", width: "device-width", initialScale: 1, colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // lang/dir follow the URL locale (/es/…, /ar/…); English output is unchanged.
    <HtmlShell className={`${chakra.variable} ${inter.variable} ${jb.variable}`}>
      {(env.gtmId || env.clarityId) && (
        <head>
          {env.gtmId && <script id="google-tag" dangerouslySetInnerHTML={{ __html: googleTagSnippet(env.gtmId) }} />}
          {env.clarityId && <script id="ms-clarity" dangerouslySetInnerHTML={{ __html: claritySnippet(env.clarityId) }} />}
        </head>
      )}
      <body>
        <SkipLink />
        {children}
        <Beacon />
        <ServiceWorker />
      </body>
    </HtmlShell>
  );
}
