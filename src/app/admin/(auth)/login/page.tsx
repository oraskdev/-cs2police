import { redirect } from "next/navigation";
import { getAuth } from "@/lib/session";
import { can } from "@/lib/rbac";
import { LoginForm } from "@/components/admin/AuthForms";

export const metadata = { title: "Sign in" };

export default async function AdminLoginPage() {
  const a = await getAuth();
  if (a && can(a.user.role, "admin.access")) redirect("/admin");
  return (
    <div className="panel p-6">
      <h1 className="text-2xl font-bold">Administrator sign-in</h1>
      <p className="mt-2 text-sm text-mute">Owner account. An authenticator code is required after the password.</p>
      <div className="mt-5"><LoginForm /></div>
      <p className="mt-5 border-t border-line pt-4 text-sm text-mute">Staff with a Steam-linked role: <a className="text-blue-2 underline underline-offset-2" href="/api/auth/steam/login?next=%2Fadmin" rel="nofollow">sign in with Steam</a>.</p>
    </div>
  );
}
