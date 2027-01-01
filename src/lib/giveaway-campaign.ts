import { JANUARY_FINAL, SERIES_PRIZES, SERIES_START, drawQuery, invitationKey, monthDraws, slotAt } from "./giveaway-calendar";
import type { Giveaway } from "@prisma/client";
import { db } from "./db";
import { decrypt, hmac, safeEqual } from "./crypto";
import { env } from "./env";
import { flag } from "./settings";
import { renderEmailHtml } from "./email-template";
import { providerFetch } from "./usage";
import { currentGiveaway, isOpen, ineligibleReason } from "./giveaway";

const previous = "christmas-gloves";
const january = JANUARY_FINAL;
const end = new Date("2027-01-31T23:59:00Z");
const day = 86400000;
const reminder = "december-daily-2026";
// One catch-up for eligible entries at the owner's second request, in the same delivery ledger.
const reminderCutoff = new Date("2026-12-27T23:10:54Z");
const invite = invitationKey(january)!;

export function campaignToken(id: string, action: "go" | "stop") {
  return id + "." + hmac(id, "giveaway-mail-" + action);
}

export function checkCampaignToken(token: string, action: "go" | "stop") {
  if (!/^[a-z0-9]{10,40}\.[a-f0-9]{64}$/.test(token)) return null;
  const id = token.split(".")[0];
  return safeEqual(campaignToken(id, action), token) ? id : null;
}

export async function stopGiveawayMail(id: string) {
  const mail = await db.giveawayMail.findUnique({ where: { id }, select: { recipientHash:true, entry: { select: { userId: true } } } });
  if (mail) await db.$transaction([
    db.giveawayEntry.updateMany({where:{userId:mail.entry.userId,marketingOptIn:true}, data:{marketingOptIn:false}}),
    db.giveawayMail.updateMany({where:{recipientHash:mail.recipientHash,unsubscribedAt:null},data:{unsubscribedAt:new Date()}}),
  ]);
}

export function campaignCopy(launch: boolean, endsAt: Date, now: Date) {
  const closing = endsAt.toUTCString().replace("GMT", "UTC");
  const finalFive = endsAt.getTime() - now.getTime() > 4 * day && endsAt.getTime() - now.getTime() <= 5 * day;
  return launch ? {
    subject: "A new CS2Police giveaway is open — one knife and one pair of gloves",
    body: "Two winners, two prizes. The first winner receives a CS2 knife and the second gets a pair of CS2 gloves. This is a new draw, so sign in with Steam and enter again. No purchase needed.",
    button: "Enter the new giveaway",
    closing,
  } : {
    subject: (finalFive ? "Final 5 days" : "Giveaway reminder") + " — claim another free CS2Police entry",
    body: "Your entry is in. Sign in with Steam now and click “Claim one more entry” for an extra ticket. Claim once per day until closing. The daily ticket resets at 00:00 UTC. No purchase needed.",
    button: "Claim today’s ticket",
    closing,
  };
}

function recipient(enc: string) {
  try { return decrypt(enc).trim().toLowerCase(); } catch { return ""; }
}

async function snapshot(giveawayId: string, campaign: string, cutoff: Date, queuedAt: Date) {
  const catchUp = campaign === reminder && queuedAt >= reminderCutoff && queuedAt.getTime() < reminderCutoff.getTime() + 45 * 60_000;
  const key = "giveaway.reminderCheck." + giveawayId;
  if (catchUp) {
    if (await db.setting.findUnique({where:{key},select:{key:true}})) return;
  } else if (await db.giveawayMail.findFirst({where:{campaign}, select:{id:true}})) return;
  const entries = await db.giveawayEntry.findMany({
    where:{giveawayId, marketingOptIn:true, disqualifiedAt:null, emailEnc:{not:""}, createdAt:{lte:catchUp ? reminderCutoff : cutoff}, campaigns:{none:{campaign}}},
    orderBy:{id:"asc"}, select:{id:true,emailEnc:true},
  });
  const suppressed = new Set((await db.giveawayMail.findMany({where:{unsubscribedAt:{not:null}},select:{recipientHash:true}})).map(m=>m.recipientHash));
  const data = entries.flatMap(e => {
    const email = recipient(e.emailEnc);
    const recipientHash = hmac(email,"giveaway-recipient");
    return email && !suppressed.has(recipientHash) ? [{entryId:e.id,campaign,recipientHash,createdAt:queuedAt,nextAttempt:queuedAt}] : [];
  });
  // Unique constraints on both entry and recipient protect concurrent runs and shared addresses.
  const added = data.length ? (await db.giveawayMail.createMany({data,skipDuplicates:true})).count : 0;
  if (catchUp) {
    const eligibleEntries = await db.giveawayEntry.count({where:{giveawayId,disqualifiedAt:null,createdAt:{lte:reminderCutoff}}});
    const accepted = await db.giveawayMail.count({where:{campaign,sentAt:{not:null}}});
    const summary = { entries:eligibleEntries, added, accepted };
    await db.setting.upsert({where:{key},create:{key,value:summary},update:{}});
    console.info("Giveaway reminder check",JSON.stringify(summary));
  }
}

async function dispatch(id: string, to: string, launch: boolean, deadline: Date, createdAt: Date) {
  const copy = campaignCopy(launch, deadline, createdAt);
  const base = env.origin + "/api/giveaway/mail/";
  const link = base + "go?t=" + campaignToken(id,"go");
  const stop = base + "stop?t=" + campaignToken(id,"stop");
  const text = [copy.body, "Entries close " + copy.closing + ".", copy.button, link,
    "You opted in to giveaway email. We count clicks on this invitation. Never send money or share Steam Guard codes."].join("\n\n");
  const html = renderEmailHtml({subject:copy.subject, text, origin:env.origin, kind:"notification",
    unsubscribe:{url:stop,label:"giveaway emails",preferencesUrl:env.origin+"/giveaway#enter"}})
    .replace("Sent to the address verified on your account.", "You opted in when entering a giveaway.")
    .replace("Open the giveaway",copy.button);
  const res = await providerFetch("resend","https://api.resend.com/emails",{
    method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer " + env.resendApiKey,"Idempotency-Key":"giveaway-mail-"+id},
    body: JSON.stringify({from:env.emailFrom, to:[to], subject:copy.subject, html, text:text+"\n\nUnsubscribe from giveaway email: "+stop,
      headers:{"List-Unsubscribe":"<"+stop+">","List-Unsubscribe-Post":"List-Unsubscribe=One-Click"}}),
  }, {retries:0, respectRetryAfter:true});
  return res.ok && !!(await res.json() as {id?:string}).id;
}

// Pre-stage two calendar months. Unique slugs make overlapping workers safe.
// Staff changes (including closed or unpublished rounds) are never overwritten.
export async function scheduleGiveaways(now: Date, template: Giveaway) {
  const month = monthDraws(now);
  const plan = [...month, ...monthDraws(now, 1)].filter(slot => slot.endsAt > now);
  const existing = await db.giveaway.findMany({
    where: { slug: { in: plan.map(slot => slot.slug) } }, select: { slug: true },
  });
  const known = new Set(existing.map(g => g.slug));
  const missing = plan.filter(slot => !known.has(slot.slug));
  if (missing.length) {
    const { count } = await db.giveaway.createMany({
      data: missing.map(({ slug, title, startsAt, endsAt }) => ({
        slug, title, startsAt: startsAt < now ? now : startsAt, endsAt,
        status: "LIVE", winnersCount: 2, prizeText: SERIES_PRIZES,
        bonusTickets: template.bonusTickets, bonusNameTag: template.bonusNameTag,
      })),
      skipDuplicates: true,
    });
    if (count) console.info("Giveaway calendar staged", JSON.stringify({ count, month: month[0].id.slice(0, 7) }));
  }
}

// The January finale opened before the three-round calendar was introduced.
// Honor its old invitation ledger and every existing ticket through January 31.
async function runSeries(now: Date) {
  const template = await db.giveaway.findUnique({ where: { slug: january } });
  if (!template) return { skipped: "missing series template" };
  await scheduleGiveaways(now, template);
  const index = slotAt(now);
  const slots = monthDraws(now);
  const slot = slots[index];
  if (slot.id === "2027-01-1") {
    // December entrants already received the January invitation. Finish only that campaign.
    if (!isOpen(template, now) || now.getTime() - template.startsAt.getTime() > 2 * day) return { idle: true };
    const prior = await db.giveaway.findUnique({ where: { slug: previous } });
    if (!prior || prior.status === "DRAFT" || prior.endsAt > now) return { idle: true };
    return deliverCampaign(prior, template, invite, true, now);
  }
  if (slot.slug === january || now.getTime() - slot.startsAt.getTime() >= 2 * day) return { idle: true };
  const priorSlot = index ? slots[index - 1] : monthDraws(now, -1)[2];
  const [prior, target] = await Promise.all([
    db.giveaway.findUnique({ where: { slug: priorSlot.slug } }),
    db.giveaway.findUnique({ where: { slug: slot.slug } }),
  ]);
  if (!prior || prior.status === "DRAFT" || prior.endsAt > now || !target || !isOpen(target, now) ||
      target.winnersCount !== 2 || target.prizeText !== SERIES_PRIZES) return { skipped: "draw not ready" };
  return deliverCampaign(prior, target, invitationKey(target.slug)!, true, now);
}

// Scheduling and opted-in invitations only. Drawing and winner notices remain staff actions.
export async function runGiveawayCampaign() {
  const now = new Date();
  if (now.getTime() >= SERIES_START) return runSeries(now);
  const source = await db.giveaway.findUnique({where:{slug:previous}});
  if (!source || source.status === "DRAFT" || source.endsAt >= end) return {skipped:"no source"};
  const existing = await db.giveaway.findUnique({where:{slug:january}});
  if (!existing && (await currentGiveaway())?.id !== source.id) return {skipped:"another active draw"};
  const next = existing ?? await db.giveaway.upsert({where:{slug:january}, update:{}, create:{
    slug:january, title:"January CS2 giveaway · Knife and gloves", winnersCount:2,
    prizeText:"Two winners. The first drawn receives one CS2 knife. The second receives one pair of CS2 gloves. CS2Police selects the exact items and contacts each winner privately.",
    startsAt:source.endsAt, endsAt:end, status:"LIVE", bonusTickets:source.bonusTickets, bonusNameTag:source.bonusNameTag,
  }});
  if (!existing) console.info("Giveaway scheduled",JSON.stringify({startsAt:next.startsAt, endsAt:next.endsAt, winners:next.winnersCount}));
  const launch = now >= source.endsAt;
  const target = launch ? next : source;
  if (!isOpen(target, now) || (await currentGiveaway())?.id !== target.id ||
      (!launch && source.endsAt.getTime() - now.getTime() > 5*day) ||
      (launch && now.getTime()-next.startsAt.getTime() > 2*day)) return {skipped:"outside window"};
  const campaign = launch ? invite : reminder;
  return deliverCampaign(source, target, campaign, launch, now);
}

async function deliverCampaign(source: Giveaway, target: Giveaway, campaign: string, launch: boolean, now: Date) {
  await snapshot(source.id,campaign,launch ? source.endsAt : now,now);
  const pending = {campaign, sentAt:null, stoppedAt:null, unsubscribedAt:null};
  const batch = await db.giveawayMail.findMany({where:{...pending, nextAttempt:{lte:now}},orderBy:{nextAttempt:"asc"},take:20});
  if (!batch.length) return {idle:true};
  // A new worker can start before Render routes traffic to its web release.
  // Fail closed until the public form advertises this exact open draw.
  if (env.isProd) {
    const ready = await fetch(env.origin+"/giveaway"+drawQuery(target.slug), {redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)})
      .then(async r => r.ok && (await r.text()).includes('data-daily-giveaway="' + target.slug + '"')).catch(()=>false);
    if (!ready) {
      console.info("Giveaway campaign", JSON.stringify({campaign,waitingForPage:true}));
      return {waitingForPage:true};
    }
  }
  if (!env.resendApiKey || !(await flag("flag.email_notifications"))) {
    console.info("Giveaway campaign", JSON.stringify({campaign,blocked:true,configured:!!env.resendApiKey,endsAt:target.endsAt.toISOString()}));
    return {blocked:"email disabled"};
  }
  let accepted=0, failed=0, skipped=0;
  for (const row of batch) {
    const at = new Date();
    if (!isOpen(target,at) || !(await flag("flag.email_notifications"))) break;
    const lock = await db.giveawayMail.updateMany({where:{...pending,id:row.id,nextAttempt:{lte:at}},
      data:{attempts:{increment:1},nextAttempt:new Date(at.getTime()+300000)}});
    if (!lock.count) continue;
    const entry = await db.giveawayEntry.findUnique({where:{id:row.entryId}});
    if (!entry) continue;
    const email = recipient(entry.emailEnc);
    const user = await db.user.findUnique({where:{id:entry.userId},select:{role:true,steamId:true,state:true,restrictReporting:true}});
    if (!user || ineligibleReason(user) || !entry.marketingOptIn || entry.disqualifiedAt || !email ||
        hmac(email,"giveaway-recipient") !== row.recipientHash ||
        (row.attempts && at.getTime()-row.createdAt.getTime()>23*3600000) ||
        (launch && await db.giveawayEntry.findUnique({where:{giveawayId_userId:{giveawayId:target.id,userId:entry.userId}}}))) {
      await db.giveawayMail.updateMany({where:{id:row.id},data:{stoppedAt:at}});
      skipped++;
      continue;
    }
    const sent = await dispatch(row.id,email,launch,target.endsAt,row.createdAt).catch(()=>false);
    if (sent) {
      await db.giveawayMail.updateMany({where:{id:row.id},data:{sentAt:new Date()}});
      accepted++;
    } else {
      failed++;
      if (row.attempts>=4) await db.giveawayMail.updateMany({where:{id:row.id},data:{stoppedAt:at}});
      break;
    }
    await new Promise(resolve=>setTimeout(resolve,550));
  }
  const pendingCount = await db.giveawayMail.count({where:pending});
  const result = {campaign,accepted,failed,skipped,pending:pendingCount,endsAt:target.endsAt.toISOString(),
    totalAccepted: await db.giveawayMail.count({where:{campaign,sentAt:{not:null}}}),
    totalStopped: await db.giveawayMail.count({where:{campaign,stoppedAt:{not:null}}})};
  console.info("Giveaway campaign",JSON.stringify(result));
  return result;
}
