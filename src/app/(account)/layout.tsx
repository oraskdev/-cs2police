import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PRIVATE_META } from "@/lib/seo";

export const metadata = PRIVATE_META;
export const dynamic = "force-dynamic";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <Footer />
    </>
  );
}
