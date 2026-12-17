import { PRIVATE_META } from "@/lib/seo";
import { Notice } from "@/components/ui";
import { safeNext } from "@/lib/steam/openid";

import {EmailLogin} from "@/components/predictions/EmailLogin";
import {predictionText} from "@/i18n/predictions";
export const metadata = { title: "Sign in with Steam or email", ...PRIVATE_META };

const ERRORS: Record<string, string> = {
  expired: "The sign-in attempt expired. Please try again.",
  cancelled: "Sign-in was cancelled. Nothing was changed.",
  failed: "Steam could not confirm the sign-in. Please try again.",
  suspended: "This account is suspended. You can appeal through the contact page.",
  deleted: "This account was deleted. Contact support if you believe this is a mistake.",
  signups_paused: "New sign-ups are temporarily paused. Existing accounts can still sign in.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  return (
    <div className="container-x flex min-h-[60vh] items-center justify-center py-12">
      <div className="panel w-full max-w-md p-6 md:p-8">
        <p className="eyebrow">Account</p>
        <h1 className="mt-2 text-3xl font-bold">Sign in with Steam</h1>
        <p className="mt-3 text-mute">You are sent to Steam’s own sign-in page. Steam tells us only your public SteamID.</p>
        {sp.error && <div className="mt-4"><Notice tone="danger">{ERRORS[sp.error] ?? ERRORS.failed}</Notice></div>}
        <a href={`/api/auth/steam/login?next=${encodeURIComponent(next)}`} rel="nofollow" className="btn btn-primary mt-6 w-full">Continue to Steam</a>
        <EmailLogin t={predictionText.en} locale="en" signin/>
        <ul className="mt-6 space-y-2 text-sm text-mute">
          <li>• We never see or ask for your Steam password, Steam Guard codes or cookies.</li>
          <li>• Check the address bar shows <span className="mono text-silver">steamcommunity.com</span> before entering anything.</li>
          <li>• Sign in to unlock and save predictions.</li>
        </ul>
      </div>
    </div>
  );
}
