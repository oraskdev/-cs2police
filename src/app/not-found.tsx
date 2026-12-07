import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { NotFoundBeacon } from "@/components/NotFoundBeacon";

export const metadata = { title: "Page not found", robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="container-x flex min-h-[55vh] flex-col items-start justify-center py-16">
        <p className="eyebrow">Error 404</p>
        <h1 className="mt-2 text-4xl font-bold md:text-5xl">This page doesn’t exist</h1>
        <p className="mt-4 max-w-xl text-lg text-mute">The link may be old or mistyped. Nothing was lost — try one of these instead.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/" className="btn btn-primary">Home</Link>
          <Link href="/tools" className="btn btn-ghost">All tools</Link>
          <Link href="/report-simulation" className="btn btn-ghost">Report a player</Link>
          <Link href="/guides" className="btn btn-ghost">Guides</Link>
        </div>
        <NotFoundBeacon />
      </main>
      <Footer />
    </>
  );
}
