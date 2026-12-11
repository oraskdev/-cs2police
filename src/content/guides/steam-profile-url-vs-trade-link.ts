import type { Guide } from "./types";

export const guide: Guide = {
  "slug": "steam-profile-url-vs-trade-link",
  "title": "Which Steam link should you share for a CS2 profile check?",
  "description": "Tell a Steam profile URL from a trade offer link, identify the public part a CS2 checker needs, and confirm the player when display names match.",
  "category": "account",
  "summary": "A CS2 profile lookup accepts a Steam Community profile link or a SteamID64. Open the player's profile and copy its address. A link that opens a trade offer serves a different purpose.",
  "body": "## Read the path after the domain\n\nOn steamcommunity.com, a profile address typically contains /profiles/ followed by a numeric SteamID64, or /id/ followed by a custom name. Both lead to a profile. A link containing /tradeoffer/new/ opens a trade form and can include a token. Keep that link out of public reports and screenshots. You can open your profile directly in Steam to get the address needed for a lookup.\n\n## Check which account you selected\n\nTwo people can use the same display name and avatar. When checking someone from a match, open their profile from the match or scoreboard. Compare the account’s SteamID64 with the one returned by the [Steam profile checker](/steam-profile-checker). The numeric ID stays with the account if the player changes the display name. Public details may be limited by profile privacy.\n\n## When a giveaway asks for a different link\n\nA skin delivery form may explicitly request a Steam trade URL so the sender can create an offer. Supply it only in the designated private field after checking the site and the purpose. For a profile lookup, paste the profile URL alone. Neither action requires giving another person your Steam password or a Steam Guard code. Review the contents of any incoming trade offer in Steam before confirming it.",
  "sources": [
    {
      "label": "Steam Support — SteamID and account names",
      "url": "https://help.steampowered.com/en/faqs/view/2816-BE67-5B69-0FEC"
    },
    {
      "label": "Steam — personal trade offer settings (sign-in required)",
      "url": "https://steamcommunity.com/my/tradeoffers/privacy"
    }
  ],
  "relatedTools": [
    "steam-profile-checker",
    "steamid-finder"
  ],
  "relatedGuides": [
    "how-to-find-your-steam-id",
    "steam-account-security-for-cs2-players"
  ],
  "published": "2026-12-11",
  "updated": "2026-12-11"
};
