# CS2Police browser extension (Manifest V3)

Two one-click entry points, both user-triggered:

1. **Report from a Steam profile** (popup): on a Steam profile, the popup shows the five reasons. One click
   on a reason tells the content script to open Steam's report form, select the reason and fill the text for that
   profile. The popup also opens cs2police.com for a full profile check or a detailed report.
2. **Report from cs2police.com** (`steam.js`): when a Steam profile is opened from the "Report on Steam" button
   on cs2police.com, the link carries the chosen reason and the report text in a `#cs2p=` fragment (fragments are
   never sent to any server). The content script opens Steam's own report form, selects the matching reason and
   fills in the text.

In both cases a small helper panel shows the report text with a Copy button and **highlights Steam's own Submit
button** so the only remaining action is one press.

**It never presses Submit.** The report is filed only when the user presses Steam's button, from their own
signed-in Steam session. The extension makes no network requests, stores nothing, and reads no cookies.

Permissions: `activeTab`; content scripts on `steamcommunity.com/profiles/*`, `steamcommunity.com/id/*` (form
filling, triggered by the fragment or by a popup message) and `cs2police.com/*` (sets one attribute so the site
knows the helper is installed). No host permissions beyond those, no background worker, no network requests, no
access to cookies or passwords.

Steam's page structure is not documented and can change. Every step is best-effort and falls back to a written
instruction in the helper panel; the text is always available to copy. **Test on a signed-in Steam account before
each store submission** (not possible from the build environment).

Load unpacked: chrome://extensions → Developer mode → Load unpacked → select this `extension/` folder.
Store package: `npm run extension:zip` writes `cs2police-extension.zip`. Publishing needs the owner's Chrome Web
Store developer account.
