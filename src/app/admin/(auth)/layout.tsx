import Link from "next/link";
import { PRIVATE_META } from "@/lib/seo";
import { Mark, Wordmark } from "@/components/Logo";

export const metadata = { title: { default: "Admin sign-in", template: "%s · Admin | CS2Police" }, ...PRIVATE_META };
export const dynamic = "force-dynamic";

export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-6 flex min-h-11 items-center gap-2"><Mark size={32} /><Wordmark className="text-xl" /><span className="badge badge-blue">Admin</span></Link>
      <main id="main" className="w-full max-w-md">{children}</main>
    </div>
  );
}
