const de = "cscheat-de-cheap-cs2-cheats-fair-play";
const win = "cscheat-win-cs2-cheating-team-trust";
export function evidence(slug: string) {
  if (slug === de) return { domain: "CSCHEAT.DE", image: "de", pricing: "price", note: "feedback", related: win, tag: "#CSCHEATWIN" };
  if (slug === win) return { domain: "CSCHEAT.WIN", image: "win", pricing: "win-price", note: "win-footer", related: de, tag: "#CSCHEATDE" };
  return null;
}
