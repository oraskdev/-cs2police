import { redirect } from "next/navigation";
import { getAuth, getMember, type Auth } from "./session";

/** For server-rendered private pages: redirects anonymous visitors to sign-in. */
export async function pageUser(next: string): Promise<Auth> {
  const a = await (next === "/dashboard" || next.startsWith("/dashboard?") || next.startsWith("/checkout/") ? getMember() : getAuth());
  if (!a) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return a;
}
