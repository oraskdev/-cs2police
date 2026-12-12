import { z } from "zod";

export const categories = [
  "Gambling",
  "Case opening",
  "Betting tech",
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
] as const;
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
  category: z.enum(categories),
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
  ["Gambling", "Case opening", "Betting tech"].includes(c.category);
export const declined = (l: Lead) =>
  ["Lost", "Do not contact"].includes(l.stage);
export const fresh = (l: Lead) => ["New", "Draft"].includes(l.stage);
export const replied = (l: Lead) => ["Replied", "Won"].includes(l.stage);
export const identity = (l: Contact) => domain(l.source);
const hooks: Record<Contact["category"], string> = {
  Skins: "when players check their inventory value",
  Trading: "when players compare skin values",
  Hardware: "when players fine-tune mouse sensitivity and crosshair settings",
  Esports: "when fans look up pro settings",
  Gaming: "when players explore our CS2 tools",
  Hosting: "when teams check server status",
  Connectivity: "when players investigate connection issues",
  Other: "when players use our CS2 tools",
  Gambling: "",
  "Case opening": "",
  "Betting tech": "",
};
export const templates = {
  Standard:
    "Hi {name} team,\n\nI’m reaching out from CS2Police.com, an independent site for Counter-Strike 2 players. {idea}\n\n{ask}",
  Short: "Hi {name} team,\n\nI’m with CS2Police.com. {idea}\n\n{ask}",
  "Follow-up":
    "Hi {name} team,\n\nFollowing up on my CS2Police.com enquiry. {ask}",
};
export const signOff =
  "\n\nBest,\nCS2Police Team\nhttps://cs2police.com\n\nIf you’d prefer no further contact, please let us know.";
export const defaultSubject = "CS2Police × {name} | {topic}";
export function pitch(
  c: Contact,
  placement: Lead["placement"],
  body: string = templates.Standard,
  title = defaultSubject,
) {
  const review = restricted(c);
  const idea = review
    ? "We’re reviewing which publishers qualify for your program. Our public tools are open to visitors of different ages. We have no verified adult-only placement available."
    : "We’d like to feature " +
      c.name +
      " " +
      hooks[c.category] +
      ". " +
      {
        "Tool banner":
          "We propose a labelled banner below a relevant tool result with a tracked link to your page.",
        "Section sponsorship":
          "We propose a labelled sponsorship on a directory section and selected related tools.",
        "Launch campaign":
          "We propose a coordinated launch across the homepage, directory and selected tools with two creative variants.",
      }[placement];
  const ask = review
    ? "Could you share the licensed markets, age-verification requirements and publisher restrictions for your program? This is an eligibility enquiry only."
    : c.channel === "Affiliate" || c.channel === "Creator"
      ? "Does your program accept independent websites for paid placements alongside your existing program?"
      : "Who handles paid placements at " +
        c.name +
        "? We’d be happy to discuss your target markets and campaign dates.";
  const values = {
    name: c.name,
    category: c.category,
    topic: review ? "Publisher eligibility" : placement,
    idea,
    ask,
    package: placement,
  };
  const render = (s: string) =>
    s.replace(
      /\{(name|category|topic|idea|ask|package)\}/g,
      (_, k: keyof typeof values) => values[k],
    );
  return { subject: render(title), message: render(body) + signOff };
}
export function initial(c: Contact): Lead {
  const placement = restricted(c)
    ? "Launch campaign"
    : c.category === "Skins" || c.category === "Trading"
      ? "Tool banner"
      : "Section sponsorship";
  return {
    ...c,
    stage: "New",
    placement,
    ...pitch(c, placement),
    revision: 0,
    quote: "",
    followUp: "",
    notes: "",
  };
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
