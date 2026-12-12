// Server-only comparison against the original release. Never replace edited or contacted leads.
import {
  fresh,
  restricted,
  pitch as currentPitch,
  templates as currentTemplates,
  type Contact,
  type Lead,
} from "./model";
const hooks: Record<Contact["category"], string> = {
  Skins: "when players check their inventory value",
  Trading: "when players compare skin values",
  Hardware: "when players fine-tune mouse sensitivity and crosshair settings",
  Esports: "when fans look up pro settings",
  Gaming: "when players explore our CS2 tools",
  Hosting: "when teams check server status",
  Connectivity: "when players investigate connection issues",
  Other: "when players use our CS2 tools",
  "CS skin betting": "",
  Gambling: "",
  "Case opening": "",
  "Betting tech": "",
};
const templates = {
  Standard:
    "Hi {name} team,\n\nI’m reaching out from CS2Police.com, an independent site for Counter-Strike 2 players. {idea}\n\n{ask}",
  Short: "Hi {name} team,\n\nI’m with CS2Police.com. {idea}\n\n{ask}",
  "Follow-up":
    "Hi {name} team,\n\nFollowing up on my CS2Police.com enquiry. {ask}",
};
const signOff =
  "\n\nBest,\nCS2Police Team\nhttps://cs2police.com\n\nIf you’d prefer no further contact, please let us know.";
const defaultSubject = "CS2Police × {name} | {topic}";
function pitch(
  c: Contact,
  placement: "Tool banner" | "Section sponsorship" | "Launch campaign",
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

export function upgradeOriginal(l: Lead, verified: boolean) {
  if (!fresh(l)) return l;
  // These are the only package names the original composer could generate.
  if (
    l.placement !== "Tool banner" &&
    l.placement !== "Section sponsorship" &&
    l.placement !== "Launch campaign"
  )
    return l;
  for (const k of Object.keys(templates) as (keyof typeof templates)[]) {
    const old = pitch(l, l.placement, templates[k]);
    if (l.subject === old.subject && l.message === old.message)
      return {
        ...l,
        ...currentPitch(
          l,
          l.placement,
          currentTemplates[k],
          undefined,
          verified,
        ),
      };
  }
  return l;
}
