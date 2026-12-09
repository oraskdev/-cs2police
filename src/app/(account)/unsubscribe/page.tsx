import Link from "next/link";
import { scopeLabel, verifyUnsubscribeToken } from "@/lib/notify/unsubscribe";
import { Unsubscribe } from "./Unsubscribe";

export const metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

/**
 * Landing page of the unsubscribe link in every notification email. Works without signing in: the signed token is
 * the authorisation. The page itself changes nothing on load (mail scanners prefetch links); the browser then sends
 * the unsubscribe POST, so a person opening the link is unsubscribed with that single click.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const v = verifyUnsubscribeToken(t);
  return (
    <div className="container-x max-w-2xl pb-10 pt-8 md:pt-12">
      <p className="eyebrow">Email preferences</p>
      <h1 className="mt-2 text-3xl font-bold">Unsubscribe</h1>
      {v && t ? (
        <Unsubscribe token={t} label={scopeLabel(v.scope)} />
      ) : (
        <div className="panel mt-6 p-5">
          <p className="text-silver">This unsubscribe link is not valid or was cut off by your email program.</p>
          <p className="mt-2 text-sm text-mute">Sign in and open <Link className="text-blue-2 underline" href="/dashboard?tab=notifications">your notification settings</Link> to turn emails off.</p>
        </div>
      )}
    </div>
  );
}
