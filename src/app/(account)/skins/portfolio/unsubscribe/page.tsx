import type { Metadata } from "next";
import { Unsubscribe } from "./Unsubscribe";

export const metadata: Metadata = { title: "Stop price alert emails", robots: { index: false, follow: false, nocache: true } };

/** Landing page for the link in a price alert email. Confirming is a POST, so link scanners cannot unsubscribe anyone. */
export default async function Page({ searchParams }: { searchParams: Promise<{ a?: string; t?: string }> }) {
  const { a, t } = await searchParams;
  return (
    <div className="container-x max-w-xl pb-10 pt-6 md:pt-10">
      <h1 className="text-2xl font-bold">Stop emails for this price alert</h1>
      <p className="mt-2 text-mute">The alert stays visible in your account; only its emails stop. You can turn emails back on, or stop all alert emails, under My skins → Price alerts.</p>
      <Unsubscribe a={typeof a === "string" ? a.slice(0, 40) : ""} t={typeof t === "string" ? t.slice(0, 80) : ""} />
    </div>
  );
}
