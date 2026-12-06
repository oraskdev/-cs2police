import Link from "next/link";
import { ForgotForm } from "@/components/admin/AuthForms";

export const metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <div className="panel p-6">
      <h1 className="text-2xl font-bold">Reset administrator password</h1>
      <p className="mt-2 text-sm text-mute">We email a single-use link to the administrator address. Your authenticator code is still needed to sign in afterwards.</p>
      <div className="mt-5"><ForgotForm /></div>
      <p className="mt-4 text-sm"><Link className="text-blue-2 underline underline-offset-2" href="/admin/login">Back to sign-in</Link></p>
    </div>
  );
}
