import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAuth } from "@/lib/session";
import { can } from "@/lib/rbac";
import { PRIVATE_META } from "@/lib/seo";
import { Mark, Wordmark } from "@/components/Logo";
import { ADMIN_NAV } from "@/components/admin/nav";
import { AdminNav, AdminSearch, AdminSignOut } from "@/components/admin/Shell";

export const metadata = { title: { default: "Admin", template: "%s · Admin | CS2Police" }, ...PRIVATE_META };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const a = await getAuth();
  if (!a) redirect("/admin/login");
  if (!can(a.user.role, "admin.access")) notFound();
  if (a.user.mustChangePassword) redirect("/admin/password");
  const verified = !!a.user.totpEnabledAt && !!a.session.mfaVerifiedAt;
  const nav = verified ? ADMIN_NAV.filter((n) => can(a.user.role, n.perm)).map(({ href, label, group }) => ({ href, label, group })) : [];
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="border-b border-line bg-ink-2 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-2 p-4">
          <Link href="/admin" className="flex min-h-11 items-center gap-2"><Mark size={28} /><Wordmark className="text-lg" /><span className="badge badge-blue">Admin</span></Link>
        </div>
        <AdminNav nav={nav} />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-line bg-[rgba(11,17,27,.9)] px-4 py-2.5 backdrop-blur md:px-6">
          {verified && can(a.user.role, "users.read") ? <AdminSearch /> : <span className="flex-1" />}
          <span className="hidden text-sm text-mute sm:inline">{a.user.personaName} · <span className="badge">{a.user.role.replace("_", " ")}</span></span>
          {verified && <Link href="/admin/account" className="btn btn-ghost btn-sm">Security</Link>}
          <Link href="/" className="btn btn-ghost btn-sm">View site</Link>
          <AdminSignOut />
        </header>
        <main id="main" tabIndex={-1} className="admin-main min-w-0 p-4 outline-none md:p-6">{children}</main>
      </div>
    </div>
  );
}
