import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { GiveawayBar } from "@/components/giveaway/GiveawayBar";
import { Snow } from "@/components/Snow";
import { isFestive } from "@/lib/season";

// The giveaway bar is server-rendered into these cached pages (no layout shift), so they re-render at most every
// 5 minutes. Admin changes to a giveaway also revalidate this layout immediately.
export const revalidate = 300;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {isFestive() && <Snow />}
      <GiveawayBar />
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <Footer />
    </>
  );
}
