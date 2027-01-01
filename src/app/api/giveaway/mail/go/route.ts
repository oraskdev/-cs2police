import { invitationTarget } from "@/lib/giveaway-calendar";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { checkCampaignToken } from "@/lib/giveaway-campaign";

export async function GET(req: Request) {
  const id = checkCampaignToken(new URL(req.url).searchParams.get("t") ?? "", "go");
  if (!id) return new Response("Invalid invitation", {status:400});
  const campaign = await db.giveawayMail.findUnique({where:{id},select:{campaign:true}}).catch(()=>null);
  if (campaign) await db.giveawayMail.updateMany({where:{id,clickedAt:null},data:{clickedAt:new Date()}}).catch(()=>null);
  const link = new URL("/giveaway",env.origin);
  if (campaign) {
    const target = invitationTarget(campaign.campaign);
    if (target) link.searchParams.set("draw", target);
    link.searchParams.set("utm_source","giveaway");
    link.searchParams.set("utm_medium","email");
    link.searchParams.set("utm_campaign",campaign.campaign);
  }
  link.hash="enter";
  return new Response(null,{status:302,headers:{Location:link.href,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}

export function HEAD() { return new Response(null, {status:204}); }
