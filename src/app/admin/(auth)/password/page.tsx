import { redirect } from "next/navigation";
import { getAuth } from "@/lib/session";
import { ChangePasswordForm } from "@/components/admin/AuthForms";

export const metadata = { title: "Set your password" };

/** Shown after the first sign-in with the initial password: nothing else in the admin area opens until it is replaced. */
export default async function ForcedPasswordPage() {
  const a = await getAuth();
  if (!a) redirect("/admin/login");
  if (!a.user.mustChangePassword) redirect("/admin");
  return (
    <div className="panel p-6">
      <h1 className="text-2xl font-bold">Set your own password</h1>
      <p className="mt-2 text-sm text-mute">You signed in with the initial password. Replace it now; the initial one stops working immediately.</p>
      <div className="mt-5"><ChangePasswordForm forced /></div>
    </div>
  );
}
