import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { getMyListing, listBlocks, listContacts } from "@/lib/community/finder";

/** The signed-in user's own listing (with their private Discord handle), contact requests and blocks. */
export const GET = route(async () => {
  const { user } = await requireUser();
  const [listing, contacts, blocks] = await Promise.all([getMyListing(user.id), listContacts(user.id), listBlocks(user.id)]);
  return json({ listing, contacts, blocks });
});
