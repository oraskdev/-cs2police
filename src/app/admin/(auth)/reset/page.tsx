import Link from "next/link";
import { ResetForm } from "@/components/admin/AuthForms";

export const metadata = { title: "Choose a new password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const token = (await searchParams).token ?? "";
  const valid = /^[A-Za-z0-9_-]{20,128}$/.test(token);
  return (
    <div className="panel p-6">
      <h1 className="text-2xl font-bold">Choose a new password</h1>
      {valid ? <div className="mt-5"><ResetForm token={token} /></div> : <p className="mt-3 text-sm text-mute">This reset link is not valid. <Link className="text-blue-2 underline" href="/admin/forgot">Request a new one</Link>.</p>}
    </div>
  );
}
