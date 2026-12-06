# CS2Police browser extension (Manifest V3)

Two user-triggered functions:

1. **Profile check / prepare report** (popup): opens cs2police.com with the Steam profile of the current tab.
2. **Report helper** (`steam.js`): when a Steam profile is opened from the "Report on Steam" button on
   cs2police.com, the link carries the chosen reason and the report text in a `#cs2p=` fragment (fragments are not
   sent to any server). The content script opens Steam's own report form, selects the matching reason, fills in
   the text and shows a small helper panel with the text and a Copy button.

**It never presses Submit.** The report is filed only when the user presses Steam's button, from their own
signed-in Steam session. The extension makes no network requests, stores nothing, and reads no cookies.

Permissions: `activeTab`; content scripts on `steamcommunity.com/profiles/*`, `steamcommunity.com/id/*` (form
filling, only when the fragment is present) and `cs2police.com/*` (sets one attribute so the site knows the helper
is installed).

Steam's page structure is not documented and can change. Every step is best-effort and falls back to a written
instruction in the helper panel; the text is always available to copy. **Test on a signed-in Steam account before
each store submission** (not possible from the build environment).

Load unpacked: chrome://extensions → Developer mode → Load unpacked → select this `extension/` folder.
Store package: `npm run extension:zip` writes `cs2police-extension.zip`. Publishing needs the owner's Chrome Web
Store developer account.
