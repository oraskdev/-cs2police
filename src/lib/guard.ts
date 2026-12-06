import { redirect } from "next/navigation";
import { getAuth, type Auth } from "./session";

/** For server-rendered private pages: redirects anonymous visitors to sign-in. */
export async function pageUser(next: string): Promise<Auth> {
  const a = await getAuth();
  if (!a) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return a;
}
