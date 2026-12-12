import { z } from "zod";

export const skinBetting = "CS skin betting";
export const categories = [
  skinBetting,
  "Case opening",
  "Skins",
  "Trading",
  "Hardware",
  "Esports",
  "Gaming",
  "Hosting",
  "Connectivity",
  "Other",
] as const;
export const channels = [
  "Partnership",
  "Business",
  "Affiliate",
  "Creator",
  "Unverified",
] as const;
export const stages = [
  "New",
  "Draft",
  "Contacted",
  "Replied",
  "Won",
  "Lost",
  "Do not contact",
] as const;
export const packages = [
  "Tool banner",
  "Section sponsorship",
  "Launch campaign",
  "Sitewide exposure",
  "Sticky header",
  "Pop-up banner",
  "Homepage feature",
  "VAC Ban Checker",
  "CS2 Inventory Lookup",
  "CS2 Inventory Value Checker",
  "Steam Profile Checker",
  "Inventory bundle",
  "Setup tools",
  "Guides and news",
] as const;
export type Placement = (typeof packages)[number];
export const placementOffers: Record<Placement, string> = {
  "Tool banner": "a labelled banner below a tool result on mobile and desktop",
  "Section sponsorship":
    "a sponsored section in the tools directory with matching placements on related pages",
  "Launch campaign":
    "a launch campaign across the homepage, directory and selected tools with two creative variants",
  "Sitewide exposure":
    "sitewide exposure through a rotating banner across the homepage, tools, guides and news on eligible pages",
  "Sticky header":
    "a sticky header strip that keeps your logo and link visible as visitors scroll on eligible pages",
  "Pop-up banner":
    "a dismissible pop-up banner after a completed tool interaction, shown at most once per session",
  "Homepage feature":
    "a featured banner below the homepage introduction with a direct link to your campaign",
  "VAC Ban Checker":
    "a sponsored banner below VAC Ban Checker results, separate from the account’s ban status",
  "CS2 Inventory Lookup":
    "a banner above the item list in CS2 Inventory Lookup, where players browse skins and compare items",
  "CS2 Inventory Value Checker":
    "a banner below the total estimate in the CS2 Inventory Value Checker",
  "Steam Profile Checker":
    "a sponsor panel below the Steam Profile Checker summary, separate from all account assessments",
  "Inventory bundle":
    "paired placements in CS2 Inventory Lookup and the CS2 Inventory Value Checker, with a separate tracking link for each",
  "Setup tools":
    "a joint sponsorship of the Crosshair Generator and Sensitivity Converter for players tuning their setup",
  "Guides and news":
    "labelled banners at natural breaks in relevant CS2 guides and news articles",
};
export const deck = "/cs2police-partnerships.pdf";
export const domain = (url: string) =>
  new URL(url).hostname.toLowerCase().replace(/^www\./, "");
const line = z
  .string()
  .trim()
  .min(1)
  .max(150)
  .regex(/^[^\r\n\u2028\u2029]+$/);
export const contact = z.object({
  name: line,
  category: z.enum([...categories, "Gambling", "Betting tech"]),
  source: z
    .string()
    .trim()
    .max(500)
    .url()
    .refine((s) => {
      try {
        const u = new URL(s);
        return (
          u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          !u.port &&
          /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) &&
          !/\s/.test(s)
        );
      } catch {
        return false;
      }
    }, "Enter a public HTTPS business URL."),
  email: z.union([z.literal(""), z.email().max(254)]),
  channel: z.enum(channels),
});
export const lead = contact.extend({
  stage: z.enum(stages),
  placement: z.enum(packages),
  subject: line,
  message: z.string().trim().min(1).max(5000),
  notes: z.string().max(2500),
  followUp: z.union([z.literal(""), z.iso.date()]),
  quote: z.union([z.literal(""), z.string().regex(/^\d{1,7}(?:\.\d{1,2})?$/)]),
  revision: z.number().int().nonnegative(),
});
export type Contact = z.infer<typeof contact>;
export type Lead = z.infer<typeof lead>;
export const restricted = (c: Contact) =>
  [skinBetting, "Gambling", "Case opening", "Betting tech"].includes(
    c.category,
  );
export const declined = (l: Lead) =>
  ["Lost", "Do not contact"].includes(l.stage);
export const fresh = (l: Lead) => ["New", "Draft"].includes(l.stage);
export const replied = (l: Lead) => ["Replied", "Won"].includes(l.stage);
export const identity = (l: Contact) => domain(l.source);
// Keep opt-outs and imports keyed to the main site even if a program is hosted on a subdomain.
export const contactPage = (c: Contact) =>
  c.source === "https://csgoempire.com/" && c.category === skinBetting
    ? "https://help.csgoempire.com/en/articles/8154475-how-does-our-referral-system-work"
    : c.source;
// Keep previously saved records available for history and suppression checks.
export const previousBetting = (c: Contact) =>
  c.category === "Gambling" ||
  c.category === "Betting tech" ||
  (c.category === "Case opening" &&
    ["rustclash.com", "cases.gg"].includes(identity(c)));
export function matchesCategory(c: Contact, filter: string) {
  if (previousBetting(c)) return filter === "Previous";
  return !filter || c.category === filter;
}
export const importContact = contact.extend({ category: z.enum(categories) });
const hooks: Record<Contact["category"], string> = {
  Skins: "as they check their inventory value",
  Trading: "as they compare skin values",
  Hardware: "as they fine-tune mouse sensitivity and crosshair settings",
  Esports: "as they look up pro settings",
  Gaming: "as they explore our CS2 tools",
  Hosting: "as they check server status",
  Connectivity: "as they investigate connection issues",
  Other: "as they use our CS2 tools",
  [skinBetting]: "",
  Gambling: "",
  "Case opening": "",
  "Betting tech": "",
};
export const templates = {
  Standard:
    "Hi {name} team,\n\nFor the first time, CS2Police.com is opening its site to advertisers. We’d like to invite {name} to be one of our founding advertising partners.\n\nPlayers find us through Google and ChatGPT to check inventory values, compare settings and prepare CS2 reports. {idea}\n\nFounding partners get early access to placements, introductory terms and first consideration for future campaigns.\n\n{ask}",
  Short:
    "Hi {name} team,\n\nWe’re opening advertising on CS2Police.com for the first time. Would {name} like to be one of our founding partners?\n\n{idea} Founding partners get early access and introductory terms.\n\n{ask}",
  "Follow-up":
    "Hi {name} team,\n\nI’m following up on our invitation to join CS2Police.com as a founding advertising partner. {idea}\n\n{ask}",
};
export const signOff =
  "\n\nBest,\nCS2Police Partnerships Team\nhttps://cs2police.com\n\nIf you’d prefer no further contact, please let us know.";
export const defaultSubject =
  "An invitation for {name} to be one of CS2Police’s first advertisers";
export const audienceLine =
  "Over 50,000 player accounts have registered on CS2Police.";
export function pitch(
  c: Contact,
  placement: Lead["placement"],
  body: string = templates.Standard,
  title = defaultSubject,
  audienceVerified = false,
) {
  const offer = placementOffers[placement];
  const general = [
    "Tool banner",
    "Section sponsorship",
    "Launch campaign",
  ].includes(placement);
  const idea =
    (audienceVerified ? audienceLine + " " : "") +
    (c.category === skinBetting
      ? "For your CS2 skins campaign, we’d like to discuss " +
        offer +
        ". Placements would be limited to adults in permitted markets."
      : restricted(c)
        ? "We’d be happy to discuss " +
          offer +
          " for suitable audiences and markets."
        : "We suggest " +
          offer +
          (general ? " to reach players " + hooks[c.category] : "") +
          ".");
  const ask =
    "Would you be open to discussing a placement? If so, which markets and dates are you considering?";
  const values = {
    name: c.name,
    category: c.category,
    topic: "Founding advertising partnership",
    idea,
    ask,
    package: placement,
  };
  const render = (s: string) =>
    s.replace(
      /\{(name|category|topic|idea|ask|package)\}/g,
      (_, k: keyof typeof values) => values[k],
    );
  const subject = render(title);
  return {
    subject:
      title === defaultSubject && subject.length > 150
        ? "Become a founding advertising partner of CS2Police"
        : subject,
    message: render(body) + signOff,
  };
}
export function initial(c: Contact, audienceVerified = false): Lead {
  const placement =
    c.category === skinBetting
      ? "Inventory bundle"
      : restricted(c)
        ? "Launch campaign"
        : c.category === "Skins" || c.category === "Trading"
          ? "Inventory bundle"
          : c.category === "Hardware"
            ? "Setup tools"
            : "Section sponsorship";
  return {
    ...c,
    stage: "New",
    placement,
    ...pitch(
      c,
      placement,
      templates.Standard,
      defaultSubject,
      audienceVerified,
    ),
    revision: 0,
    quote: "",
    followUp: "",
    notes: "",
  };
}
// Only refresh unchanged, unsent generated copy. Preserve manually edited pitches and all tracking fields.
export function refreshDraft(l: Lead, audienceVerified: boolean): Lead {
  if (!fresh(l)) return l;
  for (const template of Object.values(templates)) {
    const current = pitch(
      l,
      l.placement,
      template,
      defaultSubject,
      !audienceVerified,
    );
    if (l.message === current.message && l.subject === current.subject)
      return {
        ...l,
        ...pitch(l, l.placement, template, defaultSubject, audienceVerified),
      };
  }
  return l;
}
export function allowedChange(l: Lead, previous?: Lead) {
  if (previous?.stage === "Do not contact" && l.stage !== "Do not contact")
    return "This domain has opted out.";
  if (
    l.quote &&
    (!previous || !replied(previous)) &&
    l.quote !== previous?.quote
  )
    return "Save a reply before adding a quote.";
  if (
    !(previous && replied(previous) && replied(l)) &&
    /[$€£¥]\s*\d|\d\s*(?:USD|EUR|GBP)\b|\b(?:USD|EUR|GBP)\s*\d/i.test(
      l.subject + " " + l.message,
    )
  )
    return "Save a reply before including prices.";
  return "";
}
