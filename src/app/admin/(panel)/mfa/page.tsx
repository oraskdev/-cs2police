import { MfaForm } from "@/components/admin/MfaForm";

export const metadata = { title: "Two-factor verification" };

export default function MfaPage() {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold">Two-factor verification</h1>
      <p className="mt-2 text-sm text-mute">Staff access requires a time-based one-time code from an authenticator app (separate from your password or Steam sign-in).</p>
      <div className="panel mt-5 p-5"><MfaForm /></div>
    </div>
  );
}
