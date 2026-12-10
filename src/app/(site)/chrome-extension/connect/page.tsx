import Link from "next/link";
import { pageUser } from "@/lib/guard";

export const metadata = { title: "Your Chrome dashboard", robots: { index: false, follow: false } };

export default async function ConnectChrome() {
  const { user } = await pageUser("/chrome-extension/connect");
  return <div className="container-x max-w-xl space-y-5 py-10">
    <h1 className="text-3xl font-bold">Your Chrome dashboard</h1>
    <p>Chrome is connecting to the Steam name rewards for <strong>{user.personaName}</strong>. Signing out of this website session ends the connection.</p>
    <p role="status" id="cs2p-connect-status">Connecting your rewards…</p>
    <Link href="/dashboard?tab=rewards" className="underline">View my rewards dashboard</Link>
  </div>;
}
