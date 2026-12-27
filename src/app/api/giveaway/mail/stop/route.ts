import { checkCampaignToken, stopGiveawayMail } from "@/lib/giveaway-campaign";

function token(req:Request) {
  return checkCampaignToken(new URL(req.url).searchParams.get("t") ?? "", "stop");
}
export function GET(req:Request) {
  if (!token(req)) return new Response("Invalid link",{status:400});
  return new Response('<!doctype html><html lang="en"><title>CS2Police giveaway email</title><meta name="viewport" content="width=device-width,initial-scale=1"><h1>CS2Police giveaway emails</h1><p>Your entries and prize notifications will stay active.</p><form method="post"><button>Unsubscribe from giveaway emails</button></form></html>',
    {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
}
// Signed, purpose-specific capability. Accepts RFC 8058 and the confirmation form.
export async function POST(req:Request) {
  const id = token(req);
  if (!id) return new Response("Invalid link",{status:400});
  await stopGiveawayMail(id);
  return new Response("Unsubscribed from CS2Police giveaway emails. Your entries and prize notifications stay active.");
}
