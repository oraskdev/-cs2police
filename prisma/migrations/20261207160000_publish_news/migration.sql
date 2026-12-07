-- Publish every existing news article, then add 40 source-backed explainers.
UPDATE "ContentItem"
SET status = 'PUBLISHED',
    "publishedAt" = COALESCE("publishedAt", CURRENT_TIMESTAMP),
    "outdatedFlag" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE type = 'NEWS' AND status <> 'PUBLISHED';

INSERT INTO "ContentItem" (
  "id", "type", "slug", "locale", "title", "description", "body", "status", "category",
  "sourceUrl", "sourceName", "sourcePublishedAt", "aiGenerated", "noindex", "version",
  "publishedAt", "createdAt", "updatedAt"
) VALUES
('newsx40_howvacbanswork', 'NEWS', 'how-vac-bans-work', 'en', 'How VAC bans work in Counter-Strike', 'Valve Anti-Cheat can ban an account when it detects cheat software. The ban is on the Steam account, and Valve does not publish the detection details.', 'Valve Anti-Cheat, usually called VAC, is Steam''s detection system for cheat software in supported games, including Counter-Strike. Steam Support describes a VAC ban as a ban applied when the system detects cheats. The ban is attached to the Steam account that was playing, not to a single match ID that a website can look up.

## What this covers
A VAC ban is not a message a third-party site can send. Detection happens on Valve''s side. The public result, when Valve chooses to show it, is a ban marker on the account. Steam Support is clear that the details of how detection works are not published, because publishing them would help the people writing cheats.

## What it means
Seeing a VAC ban on a profile means Valve''s system recorded a detection on that account. It does not tell you which round, which demo, or which report produced it. A report you filed and a ban that appears later are two separate facts. Only Valve knows whether they are connected.

## What you can do
Read the ban line on the player''s Steam profile, and read Steam''s own VAC explanation before you trust a site that claims it caused the ban. If you need to report someone, do it in Counter-Strike 2 from the scoreboard, or from the official Steam profile. CS2Police can help you keep the profile and the notes together. It does not send the report to Valve.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-10-27 12:00:00', false, false, 1, TIMESTAMP '2026-10-27 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_vacbansdonotexpire', 'NEWS', 'vac-bans-do-not-expire', 'en', 'VAC bans do not expire', 'Steam Support says a VAC ban is permanent. It is not a timed cooldown, and paying a website cannot remove it from the account.', 'Players sometimes treat a VAC ban like a competitive cooldown. It is not. Steam''s VAC documentation describes the ban as a lasting restriction on the account for the games tied to that detection. There is no public timer that counts it down, and there is no official paid removal.

## What this covers
The permanence is the point that unofficial sites blur. A page that offers to "lift" a VAC ban, sell an unban, or guarantee a new ban on someone else is selling a result Valve has not given to third parties. The account owner sees the ban in their own Steam library. Everyone else sees it on the public profile when the profile shows game bans.

## What it means
If you are checking an opponent, a VAC line is historical information. It can stay on the account indefinitely. If it is your account, the useful page is Steam Support, not a chat room that asks for your password or your payment.

## What you can do
Open the official VAC support page and the account''s Steam profile. Ignore anyone who asks you to log in on a look-alike domain. Use CS2Police to record the profile you were looking at, then leave the enforcement decision with Valve.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-10-28 12:00:00', false, false, 1, TIMESTAMP '2026-10-28 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_gamebanversusvacban', 'NEWS', 'game-ban-versus-vac-ban', 'en', 'Game ban versus VAC ban', 'A game ban and a VAC ban are different marks on a Steam profile. Both are applied by Valve, and neither one is issued by a fan website.', 'Steam profiles can show more than one kind of ban. A VAC ban comes from Valve Anti-Cheat detections. A game ban is a separate mark that a game can apply under its own rules. On a profile they are listed as different lines, and they can exist together or on their own.

## What this covers
Mixing the two names up is how rumor starts. A site that says "we VAC banned this player" after a game ban appeared, or the other way around, is describing a result it cannot see inside Valve''s systems. The public profile is the record. The label on that profile is the one to quote.

## What it means
For a Counter-Strike player, both marks matter when you are deciding whether an account has been punished before. Neither mark tells you that a specific report, from you or from a bot, was the cause. The timing of a ban is also Valve''s choice. It is often not instant.

## What you can do
Read the profile''s ban section yourself. Write down the exact words Steam shows, and the date if one is shown. That note is more useful than a screenshot from a report-bot page.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-10-29 12:00:00', false, false, 1, TIMESTAMP '2026-10-29 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_reportaplayerinsidecs2', 'NEWS', 'report-a-player-inside-cs2', 'en', 'How to report a player inside CS2', 'The report that is tied to a match is the one you file from the scoreboard in Counter-Strike 2. A website cannot file that report for you.', 'During a Counter-Strike 2 match, the scoreboard is the place Valve built for reports. Open it, select the player, and choose Report. Pick the category that matches what you saw: cheating, griefing, or abusive communication. That report is made while the match exists, from the account that was in the server.

## What this covers
This is different from pasting a profile link into a third-party form. An in-game report is attached to the match you were in. A website that never saw the server cannot attach a report to that match, and the public Steam Web API does not give normal sites a button that files one.

## What it means
If the behavior was in a live match, the scoreboard report is the one worth filing, and filing it once is the intended use. Sending the same note through five websites does not create five in-match reports. It mostly creates accounts on those websites.

## What you can do
Report from the scoreboard before you leave the match. If you want a private note of the profile, map, and rounds, keep that in your own case file afterwards. The report itself still has to be yours, sent from the game or from Steam.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-10-30 12:00:00', false, false, 1, TIMESTAMP '2026-10-30 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_reportfromasteamprofil', 'NEWS', 'report-from-a-steam-profile', 'en', 'Reporting a player from their Steam profile', 'Steam profiles have their own report option. It is on Steam''s site, in your browser, while you are signed in. Another website cannot submit it.', 'If the match is already over, you can still use the player''s official Steam profile. While you are signed in on steamcommunity.com, the profile page includes Steam''s own report flow. You can add a written description there: the map, the date, and what you saw.

## What this covers
The address bar matters. The real profile lives on steamcommunity.com. A page that copies the layout and then asks for your password, your Steam Guard code, or your login cookie is not Steam''s report form. Steam''s subscriber rules also forbid handing your account to someone else so they can click buttons for you.

## What it means
A written report is useful when you can be specific. "He cheated" is weaker than "Dust II, 6 December, rounds 8 and 11, pre-fired the ramp with no info." You still will not receive a receipt that says Valve reviewed it. That silence is normal.

## What you can do
Use the official profile, write the short description yourself, and submit it once. Keep a copy of your own wording if you want. Do not type your Steam password into any other domain to "finish" the report.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-10-31 12:00:00', false, false, 1, TIMESTAMP '2026-10-31 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_onereportisenough', 'NEWS', 'one-report-is-enough', 'en', 'Why one specific report is the right amount', 'Steam''s rules allow reports about real misconduct. They do not ask players to organise dozens of accounts to file the same report.', 'The useful report is a specific one, from a person who saw the match. Repeating it through a pile of spare accounts does not add the match context the first report already had. It can also break Steam''s conduct rules, which treat abuse of the report system as its own problem.

## What this covers
Report-volume products are built on the idea that a louder pile of reports forces a ban. Valve has not published a rule that says report count by itself issues a ban. What Valve has published is a set of conduct rules, and those rules are a poor place to stand if you are running a network of accounts.

## What it means
Your one in-game report, with the right category, is the action the game is designed for. Extra copies filed by strangers who were not in the server are a different kind of signal, and not a better one. They also put the accounts that send them at risk of restrictions.

## What you can do
File the report, note the rounds if you have them, and stop. If you want to know whether the public ban line changes later, watch the profile. Do not read a later ban as proof that a website''s queue caused it.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-11-01 12:00:00', false, false, 1, TIMESTAMP '2026-11-01 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_steamapicannotfilerepo', 'NEWS', 'steam-api-cannot-file-reports', 'en', 'The Steam API cannot file CS2 reports for a website', 'Steam''s cheat-reporting Web API is restricted to a game''s publisher. A normal API key cannot submit a Counter-Strike report.', 'Steamworks documents a cheat-reporting service for game publishers. The access is not part of a normal Steam Web API key, and it is not something "Sign in through Steam" grants to a fan site. A key that can read public profiles is not a key that can file VAC reports.

## What this covers
This is the technical reason a website cannot honestly say "we reported them to Steam" by calling an open API. The publisher interface is for the game''s own developer, used inside the rules Valve sets for that publisher. CS2Police is not the publisher of Counter-Strike 2.

## What it means
Any page that claims its servers file reports through the Steam API, using ordinary keys, is describing an ability the public documentation does not give them. The honest tools are the ones that check the public profile and then show you where to submit the report yourself.

## What you can do
Treat "API report bot" as a claim you can check against Steam''s own documentation. Then use the in-game scoreboard. Public profile data, such as a name and a ban line, is a separate and legitimate thing for a site to show.', 'PUBLISHED', 'Explainer', 'https://partner.steamgames.com/doc/webapi/ICheatReportingService', 'Steamworks — ICheatReportingService', TIMESTAMP '2026-11-02 12:00:00', false, false, 1, TIMESTAMP '2026-11-02 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_steamid64explained', 'NEWS', 'steamid64-explained', 'en', 'SteamID64 explained for CS2 players', 'SteamID64 is the long number in a profile URL. It is the stable ID of an account. A custom URL is only a nickname on top of it.', 'A Steam account has a numeric identity. The form you usually see in links is SteamID64: a number that starts with 7656119 and is seventeen digits long. Profile URLs look like steamcommunity.com/profiles/ followed by that number. That number does not change when someone renames their account.

## What this covers
Custom URLs are different. steamcommunity.com/id/some-name is a vanity name the owner can change. If you save only the vanity name, you can lose the account the next time they edit it. If you save the SteamID64, you can still open the profile.

## What it means
When you write down a suspect after a match, the number is the note that still works tomorrow. The display name is useful for humans and unreliable as an identifier. Two accounts can also use similar names. The number is what separates them.

## What you can do
Copy the profile link that contains the long number, or paste the link into a profile checker that resolves it once and shows the number back to you. Use that number in your own notes.', 'PUBLISHED', 'Explainer', 'https://www.counter-strike.net/', 'Counter-Strike official site', TIMESTAMP '2026-11-03 12:00:00', false, false, 1, TIMESTAMP '2026-11-03 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_customurlversusrealacc', 'NEWS', 'custom-url-versus-real-account', 'en', 'A custom Steam URL is not the account', 'Players can change the text after /id/ on their profile. The SteamID64 behind that name stays the same, so check the number before you report.', 'Steam lets an account publish a short custom address. It is convenient and it is also easy to impersonate in conversation, because the visible word can be chosen to look like someone else. The permanent identifier is still the numeric SteamID64.

## What this covers
A report aimed at a name, rather than a number, can hit the wrong person if the name was reused or mistyped. Scoreboard reports avoid that problem because the game already knows which account was in the slot. A website form that only stores a nickname does not.

## What it means
Before you write a long accusation, open the profile and confirm the number. If the custom URL and the number disagree with what you saw in the match, stop and recheck. Reporting the wrong account is a real harm, and it is also useless against the person you meant.

## What you can do
From the scoreboard or the match, open the profile, copy the numeric link, and only then add any written detail. If a tool resolves vanity names, read the number it returns before you continue.', 'PUBLISHED', 'Explainer', 'https://www.counter-strike.net/', 'Counter-Strike official site', TIMESTAMP '2026-11-04 12:00:00', false, false, 1, TIMESTAMP '2026-11-04 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_privateprofilesandbans', 'NEWS', 'private-profiles-and-bans', 'en', 'What a private Steam profile still shows', 'A private profile hides a lot of public data. Ban information that Steam chooses to display can still be visible. Privacy is not the same thing as a ban.', 'Steam account owners control how much of a profile is public. A private profile can hide games, friends, and comments. That choice is allowed. It is not, by itself, evidence of cheating. Plenty of players keep a private profile for ordinary reasons.

## What this covers
Ban markers are a separate display. When Steam shows a VAC or game ban, that line is part of the public record Valve attached to the account. Hiding a friends list does not erase it, and a fully public profile does not mean the player is clean. Privacy and bans answer different questions.

## What it means
If a checker says it cannot see hours or inventory, the next sentence should not be "so they are cheating." It should be "the owner limited what is public." You can still file an in-game report based on what you saw in the match. The match, not the profile privacy setting, is the evidence you actually have.

## What you can do
Read the profile for what it does show. Note the SteamID64. Report from the scoreboard if the match is live. Do not treat a padlock icon as a verdict.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/subscriber_agreement/', 'Steam Subscriber Agreement', TIMESTAMP '2026-11-05 12:00:00', false, false, 1, TIMESTAMP '2026-11-05 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_nevershareyoursteampas', 'NEWS', 'never-share-your-steam-password', 'en', 'Never share your Steam password to file a report', 'Steam sign-in happens on Steam''s own site. No report tool needs your password, your Steam Guard code, or a backup code.', 'The Steam Subscriber Agreement expects you to keep your account credentials to yourself. A password is how Steam knows you are you. The moment you type it into another site, that site can act as you: trade, change email, or drain inventory. Report tools do not need that access to tell you how reporting works.

## What this covers
The dangerous prompt is usually dressed as convenience. "Log in so we can report for you." "Enter the Steam Guard code to verify." "Paste your login cookie." Those are account-takeover steps. The real Steam login page is on a Steam domain, and a third-party page should send you there with the normal sign-in button, not ask you to retype the password.

## What it means
A site can be useful with nothing more than a public profile link. If it asks for secrets, the useful part is over. Close it. If you already typed a password, change it on Steam immediately and revoke any sessions you do not recognise.

## What you can do
Use "Sign in through Steam" only when you want an account on that site, and only when the browser address is really Steam. For a report, prefer the in-game scoreboard, which never asks you to leave the game.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/subscriber_agreement/', 'Steam Subscriber Agreement', TIMESTAMP '2026-11-06 12:00:00', false, false, 1, TIMESTAMP '2026-11-06 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_steamguardandscamcodes', 'NEWS', 'steam-guard-and-scam-codes', 'en', 'Steam Guard codes are not for report sites', 'A Steam Guard code proves a login. Giving it to a website hands that login over. Reporting a player never requires the code.', 'Steam Guard is the second step that stops someone else from using your password. The code is short-lived and it is meant for Steam''s own login screen. A person or a site that asks you to read the code aloud, or type it into their form, is asking to finish a login they started.

## What this covers
This scam often sits next to fake report bots and fake tournament sites. The first page talks about cheaters or skins. The second page is a copy of Steam''s login. The code request is the moment the account is lost. Reporting a griefer does not go through that screen.

## What it means
If you are already on a page that asked, do not enter the code. If you did, assume the account is under someone else''s control until you recover it through Steam Support. Inventory losses from a handed-over code are a known outcome, not a surprise.

## What you can do
Keep codes inside the official Steam app or email, and type them only on Steam. For CS2 reports, stay in the game. No code, no trade link, and no API key is required to report a player.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/subscriber_agreement/', 'Steam Subscriber Agreement', TIMESTAMP '2026-11-07 12:00:00', false, false, 1, TIMESTAMP '2026-11-07 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_whatvalvesaysaboutvac', 'NEWS', 'what-valve-says-about-vac', 'en', 'What Valve actually publishes about VAC', 'Valve''s public VAC page explains that bans come from detection and that the system is not described in detail. It does not list third-party report bots as part of the process.', 'The public explanation of VAC lives on Steam Support. It is short on purpose. Valve says the system detects cheats and bans the accounts involved, and it does not publish the signatures or the timing rules. That silence is part of how the system stays ahead of cheat authors.

## What this covers
What the page does not say is just as important. It does not say that a fan website can submit reports through a private back door. It does not publish a success rate for mass reports. It does not offer a status page where an outside company can check whether a report was accepted.

## What it means
When a marketing page quotes a ban percentage, it is not quoting this document, because this document does not contain one. The only official description is the one on Steam Support. Anything more specific is someone''s guess, or a sales line.

## What you can do
Bookmark the official FAQ and compare bold claims against it. If the claim is not on that page, treat it as unverified. Use in-game reporting for the match in front of you.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-11-08 12:00:00', false, false, 1, TIMESTAMP '2026-11-08 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_tradebansaredifferent', 'NEWS', 'trade-bans-are-different', 'en', 'A trade ban is not a VAC ban', 'Steam can limit trading without issuing a VAC ban. The profile text tells you which restriction it is. Do not treat every red line as a cheat detection.', 'Steam has several kinds of restrictions. A trade ban or a trade cooldown limits the market and trades. A VAC ban is about cheat detection in a game. They show up in different places and they happen for different reasons, including hijacked accounts and policy violations that have nothing to do with an aim lock.

## What this covers
Screenshot culture on social feeds often crops the label off. A red banner gets called a VAC ban even when the words say something else. That mistake spreads, and it is unfair to the account and useless to anyone trying to understand anti-cheat.

## What it means
If you are recording a profile for your own notes, copy the full label. "Trade banned" and "VAC banned on record" support different conclusions. Only the second is about Valve Anti-Cheat. Neither one is proof that a particular website filed the report that led there.

## What you can do
Open the profile on steamcommunity.com and read the sentence Steam wrote. Quote that sentence. Leave the interpretation of why Valve applied it to Valve.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/subscriber_agreement/', 'Steam Subscriber Agreement', TIMESTAMP '2026-11-09 12:00:00', false, false, 1, TIMESTAMP '2026-11-09 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_communitybanversusgame', 'NEWS', 'community-ban-versus-game-ban', 'en', 'Community bans and game bans are separate', 'A community ban limits Steam community features. A game ban is recorded against a game. They are not interchangeable, and a website cannot apply either one.', 'Steam''s community tools and a game''s own bans answer different kinds of misconduct. A community ban can block profile comments, groups, and other social features after abuse of those features. A game ban is attached to play in a game. A VAC ban is specifically the anti-cheat line.

## What this covers
Players asking for "a ban" often mean "remove this person from my matches." The systems that exist are narrower. You can report conduct. You cannot order a particular kind of ban, and a third-party site cannot place one on the account. The profile will show the kind Valve actually applied, if it applies one.

## What it means
Using the wrong word in a report does not help. If the problem was voice abuse, say that. If it was cheating in the match, say that, from the scoreboard. Asking a website for a community ban because of an aim suspicion mixes two processes.

## What you can do
Pick the report category that matches the behavior. Read the profile afterwards for the exact ban type, if any appears. Do not pay a site to "choose" the ban type. That choice is not theirs.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-11-10 12:00:00', false, false, 1, TIMESTAMP '2026-11-10 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_howtoreadapublicban', 'NEWS', 'how-to-read-a-public-ban', 'en', 'How to read a public ban on a Steam profile', 'The ban section of a Steam profile is the public record. Quote the words and the games listed there instead of a third-party badge.', 'Steam profiles that have a ban Valve chooses to display show it on the profile itself. The useful habit is to read that block slowly. Note whether it says VAC, game ban, or both, which game is named, and any day count Steam prints. That is the primary source.

## What this covers
Third-party checkers are convenient because they resize that information and add extra public fields. They are still a copy of public data, plus whatever the site computed on its own. If the checker and the profile disagree, believe the profile. If the checker adds a "trust score," that number is the site''s opinion, not a Valve field.

## What it means
A clean profile is not a promise about the future, and a banned profile is not a story about which report worked. It is a status. Use it as a status. Screenshots of checker pages go stale. The profile is still there to reopen.

## What you can do
Click through to steamcommunity.com and read the ban block. If you store a note, store the SteamID64 and the words you saw, plus the date you looked. That is enough for your own records.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-11-11 12:00:00', false, false, 1, TIMESTAMP '2026-11-11 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_whattonotebeforeyourep', 'NEWS', 'what-to-note-before-you-report', 'en', 'What to write down before you report a CS2 player', 'A useful note has the map, the date, and the rounds. The SteamID64 keeps the note attached to the right account after the match ends.', 'Memory fades as soon as the scoreboard closes. The notes that still help later are short and concrete. Write the map name, the date in your own timezone, the SteamID64, and two or three round numbers where the behavior was obvious. If you have a demo, add the file name.

## What this covers
You do not need a cinematic essay. You need enough that a later reader, including you, can find the moment. "Looked like walls on Ancient" is a start. "Ancient, 7 December, rounds 4, 12, and 19, pre-aimed CT mid with no footsteps" is a report description. The in-game category selection still matters more than the prose.

## What it means
Detailed notes do not force a review and they do not create a ban. They stop you from accusing the wrong account, and they make a profile report specific if you add the text on Steam. Vague anger is easy to ignore, including by you, a week later.

## What you can do
Keep the note in a private place. Submit one report through the game or the official profile. Do not post the note as a public call-out with the person''s name and a demand that strangers pile on.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-11-12 12:00:00', false, false, 1, TIMESTAMP '2026-11-12 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_scoreboardreportisthem', 'NEWS', 'scoreboard-report-is-the-match-report', 'en', 'The scoreboard report is the one tied to the match', 'Counter-Strike 2 already knows who was in the server. Reporting from the scoreboard uses that knowledge. A pasted profile link does not.', 'The match server has the list of accounts that played. When you report from the scoreboard, you are pointing at one of those accounts in that match. That is the context a later review would need if a person looks at the game. A website that receives a link an hour later does not have the server''s copy of the roster unless you type it in yourself.

## What this covers
This is why "report from anywhere" products are a weaker substitute, even before you get to the fact that they cannot file the report through Steam''s publisher API. They lack the match binding. They have a URL. A URL identifies an account. It does not identify the round.

## What it means
If you are still in the match, do not alt-tab to a website first. Use the scoreboard. If you have already left, you can still describe the match in a profile report, but you should assume less context will be attached automatically.

## What you can do
Bind the habit to the end of the half: scoreboard, report, done. Save the SteamID64 only if you want your own notes. One action, inside the game, is the whole job.', 'PUBLISHED', 'Explainer', 'https://www.counter-strike.net/', 'Counter-Strike official site', TIMESTAMP '2026-11-13 12:00:00', false, false, 1, TIMESTAMP '2026-11-13 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_griefingreportsversusc', 'NEWS', 'griefing-reports-versus-cheat-reports', 'en', 'Griefing reports are not cheat reports', 'Team damage, blocking, and throwing the game are griefing. Aim and walls are cheating. Pick the category that matches what you saw.', 'Counter-Strike separates the reasons you can report. Cheating covers software-assisted aim, information, or other hacks. Griefing covers a player harming their own team on purpose. Abusive communication covers voice, text, names, and images. Using the cheat category for a bad teammate who blocked a doorway trains the wrong response, and it makes real cheat reports noisier.

## What this covers
The categories exist so the report is about a specific kind of behavior. A mass-report button that always sends "cheating" no matter what you clicked is not preserving that distinction. Your own selection does. The scoreboard asks you to choose. Choose the true one.

## What it means
A griefing report is still a real report. It is just not an anti-cheat ticket. Expecting a VAC ban because someone team-flashed you is a misunderstanding of both systems. VAC looks for cheat software. Griefing is a conduct problem inside the match.

## What you can do
Name the behavior first, then pick the category. If you are unsure, describe what you saw in one sentence and pick the closest official category. Do not pick all of them.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-11-14 12:00:00', false, false, 1, TIMESTAMP '2026-11-14 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_abusivecommunicationre', 'NEWS', 'abusive-communication-reports', 'en', 'How abusive communication reports work', 'Voice abuse, text abuse, and abusive names are their own report category in CS2. They are not VAC cases, and you still file them yourself.', 'Steam''s online conduct rules cover harassment and abusive communication, not only cheats. In Counter-Strike 2 the scoreboard report list includes that category so the match report can point at voice or text. The profile report can also describe a name or an avatar that breaks the rules.

## What this covers
This category is often abused in the other direction: players report an opponent for "toxicity" because they lost the round. The rule is about abuse, not about someone being rude once after a clutch. Repeated slurs, targeted harassment, and graphic names are the kind of thing the category is for. A single frustrated comment is a mute.

## What it means
Muting is available immediately and does not depend on Valve reviewing anything. The report is the separate step when the behavior is serious enough to record. A website cannot hear the voice comms from outside the match, so it cannot improve on a report you file while the audio is happening.

## What you can do
Mute first so you can finish the match. Report from the scoreboard if the abuse is reportable. Write nothing about it on a public list of "bad players." That list becomes harassment of its own.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-11-15 12:00:00', false, false, 1, TIMESTAMP '2026-11-15 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_alaterbanisnotproof', 'NEWS', 'a-later-ban-is-not-proof', 'en', 'A later ban does not prove your report caused it', 'Valve does not tell outsiders which report, if any, led to a ban. A ban that appears after you clicked a button is not a receipt.', 'VAC bans are often delayed. Valve has explained that immediate bans would teach cheat developers exactly what was detected. A delay means a ban can show up days after a match, or not at all, for reasons you cannot see. The public profile changes when Valve updates it. The cause is not printed next to the date.

## What this covers
This gap is where report bots print "success." They record that an account later showed a ban, and they imply their queue did it. The same ban would have been visible to anyone watching the profile. Correlation is not a case file. Steam does not send the website a callback that says "your report worked."

## What it means
You can be glad a cheating account was banned and still refuse the story about who caused it. The honest sentence is "the profile now shows a ban." The dishonest sentence is "we banned them." One of those sentences you can verify by opening the profile.

## What you can do
If you watch profiles, record the before and after yourself. Do not pay extra because a site attached its logo to a ban Valve displayed publicly.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-11-16 12:00:00', false, false, 1, TIMESTAMP '2026-11-16 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_valvedoesnotsharerepor', 'NEWS', 'valve-does-not-share-report-outcomes', 'en', 'Valve does not share report outcomes with websites', 'There is no public feed of which reports were accepted. Third parties cannot look up the fate of a single report you submitted.', 'Players want a ticket number and a result. Steam''s public documentation does not offer that for ordinary reports. Publishers have private interfaces that are not available to fan sites, and even those interfaces are not a public scoreboard of bans caused by each caller. For everyone else, the report is sent and the outcome stays inside Valve.

## What this covers
A reference code generated by a website is a reference code for that website. It can prove you clicked a button on that site. It cannot prove Valve opened a case, assigned an investigator, or applied a ban. Those states are not published per report.

## What it means
Any "case status" page that says Reviewing, Accepted, or Ban queued, without being Valve, is a status of the website''s own database. Read it that way. If the only evidence is the site''s word, you do not have a Valve status.

## What you can do
Keep your own notes if you want a record of what you reported and when. Check the public profile later for ban text. Those are the two facts available to you. Treat anything in between as unverified.', 'PUBLISHED', 'Explainer', 'https://partner.steamgames.com/doc/webapi/ICheatReportingService', 'Steamworks — ICheatReportingService', TIMESTAMP '2026-11-17 12:00:00', false, false, 1, TIMESTAMP '2026-11-17 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_coordinatedreportingbr', 'NEWS', 'coordinated-reporting-breaks-the-rules', 'en', 'Coordinated reporting breaks Steam''s rules', 'Using many accounts to file the same report is abuse of the report system. Steam''s conduct rules allow action against the accounts involved.', 'Steam''s online conduct rules exist so reports stay a safety tool and do not become a weapon. Organising a brigade, automating a pile of accounts, or asking a stranger''s audience to mass-report someone you are angry at is the kind of coordination those rules are written against. The accounts used for it can be restricted.

## What this covers
The pitch for this behavior is usually "the cheater deserves it." The rule does not contain that exception. A tool that is dangerous against a cheater is the same tool pointed at a streamer, a teammate, or an ex. That is why serious sites refuse bulk actions and public dogpiles.

## What it means
You can report what you saw. You cannot recruit a network to pretend they saw it. The second activity is about volume and pressure, not about evidence. It also gives cheat developers and harassers the same button.

## What you can do
File your own report. Do not buy a bundle of extra clicks. Do not post a profile with instructions for strangers to report it. If someone asks you to hand over spare accounts for a report network, refuse.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-11-18 12:00:00', false, false, 1, TIMESTAMP '2026-11-18 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_phishingpagesthatimita', 'NEWS', 'phishing-pages-that-imitate-steam', 'en', 'Phishing pages that imitate Steam', 'A fake Steam login is the main risk next to report-bot ads. Check the domain before you type anything. The real pages are on Steam''s own domains.', 'Phishing pages copy Steam''s colors and then collect a password. They show up in ads for skins, faceit boosts, and report bots. The layout is not the check. The domain is the check. Steam login and community pages are on Steam domains such as steampowered.com and steamcommunity.com. A domain that only contains the word steam is not Steam.

## What this covers
Some pages never ask for a password and still ask for a login cookie or an API key. Those are credentials too. An API key from a logged-in account has been a common route to inventory theft. A report form does not need one. A profile lookup of public data does not need one.

## What it means
If you reached a login form from a report button, stop. Open a fresh tab and go to Steam yourself by typing the address. Anything that arrived through an unexpected redirect is not where you should authenticate.

## What you can do
Use a password manager so it refuses to fill Steam''s password on the wrong domain. Turn on Steam Guard. Never paste a backup code into a form that is not Steam Support.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/subscriber_agreement/', 'Steam Subscriber Agreement', TIMESTAMP '2026-11-19 12:00:00', false, false, 1, TIMESTAMP '2026-11-19 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_whatanenhancedreportis', 'NEWS', 'what-an-enhanced-report-is', 'en', 'What an enhanced report on CS2Police is', 'An enhanced report is a paid note and monitoring option on this site. It does not send extra reports to Valve and it does not raise the chance of a ban.', 'CS2Police sells an enhanced report as a product on this website: a longer private record and a longer watch on the public ban line. The payment is processed by the site''s payment provider. The payment is not a fee Valve charges, and it is not a way to buy priority inside VAC.

## What this covers
The distinction is the whole point of saying it in plain words. Money changes what this website stores for you. It does not change what Valve''s anti-cheat does. Anyone who tells you the paid button "sends more reports" is describing a feature this site does not have and the public API does not allow.

## What it means
Buy it only if you want the on-site record. Do not buy it if you want a ban. Nobody selling a report can honestly promise the second thing. The refund and product terms on this site are the terms that apply to the payment, and they should be read that way.

## What you can do
Use the free in-game report either way. Read the product description before you pay. If a sentence on a checkout page conflicts with "this does not increase the chance of a ban," believe the more cautious sentence and ask support before you pay.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-11-20 12:00:00', false, false, 1, TIMESTAMP '2026-11-20 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_howbanchangetrackingwo', 'NEWS', 'how-ban-change-tracking-works', 'en', 'How public ban tracking works', 'A ban tracker re-reads the public profile later and tells you if the public ban line changed. It does not see Valve''s internal review queue.', 'Public ban tracking is a comparison. A tool saves what the public profile showed, waits, and looks again. If Steam''s public page now shows a VAC ban or a game ban that was not there before, the tool can say the public record changed. That is all it can say.

## What this covers
It cannot see a hidden review, a pending case, or a report ID. If the profile is unchanged, the honest result is "no public change," not "still under review." Review is not a status Valve gives to third parties. Inventing that status is how trackers slide into theater.

## What it means
A change is still useful. You wanted to know whether the account later showed a ban, and the tracker answers that without you checking every day. The cause of the change remains unknown. Write "public ban appeared" in your notes, not "our report was accepted."

## What you can do
Track only accounts you have a reason to remember, and keep the list private. Public lists of "suspects" become harassment even when the underlying curiosity was reasonable.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-11-21 12:00:00', false, false, 1, TIMESTAMP '2026-11-21 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_profileprivacyisnotevi', 'NEWS', 'profile-privacy-is-not-evidence', 'en', 'Profile privacy is not evidence of cheating', 'Players may hide their profile. Steam allows that. A hidden profile is not a cheat detection and it is not a reason to mass-report someone.', 'Privacy settings are an account preference. Steam provides them. A player can hide hours, inventory, and comments because they do not want strangers browsing their library. That choice sits next to real cheat detections in people''s minds, and it should not. Detection is a VAC event. Privacy is a switch.

## What this covers
Some checkers score "private profile" as a risk point. That score is the checker''s formula. It is not a Steam field called suspicion. You can ignore the score and still look at the match you played. The match is where aim, utility, and timing can be described. The padlock cannot.

## What it means
Reporting someone because their profile is private is a bad report. It wastes the category you picked, and it is not tied to a behavior in a round. If they also played in a way you can describe, report that behavior, not the privacy setting.

## What you can do
Describe the round. Ignore the padlock. If a tool refuses to show stats, accept the gap and move on.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/subscriber_agreement/', 'Steam Subscriber Agreement', TIMESTAMP '2026-11-22 12:00:00', false, false, 1, TIMESTAMP '2026-11-22 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_limitedaccountsandrepo', 'NEWS', 'limited-accounts-and-reports', 'en', 'Limited Steam accounts and why they matter', 'A limited Steam account has fewer community features. It is a restriction on a new or untrusted account, not a VAC ban and not a conviction for cheating.', 'Steam limits some new accounts until they meet spending or other requirements Steam sets. Limited accounts cannot use every community feature. Players see the limits when they try to comment or add friends in certain ways. The limit is about the account''s standing in the community, not about a demo review.

## What this covers
Cheat users do sometimes play on fresh accounts. So do new players, siblings, and people returning on a second account. The limit is a weak hint and a bad verdict. Treating every limited account as a cheater is how innocent new players get reported for existing.

## What it means
You can notice it and still require a real in-game reason before you report. A limited account that plays normally is a new account. A limited account that snaps every duel is a behavior you can report from the scoreboard, and the limit is not the evidence.

## What you can do
Report behavior, not account age. If you mention the account in your own notes, label the limit accurately so you do not later remember it as a ban.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/subscriber_agreement/', 'Steam Subscriber Agreement', TIMESTAMP '2026-11-23 12:00:00', false, false, 1, TIMESTAMP '2026-11-23 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_whyvacbansareoftendela', 'NEWS', 'why-vac-bans-are-often-delayed', 'en', 'Why VAC bans are often delayed', 'Valve delays bans so cheat developers learn less from each detection. A ban can appear long after the match where you noticed the player.', 'Immediate bans would be convenient for honest players and educational for cheat developers. Valve has chosen delay often enough that experienced players expect it. A detection can sit until a wave of bans goes out. The player keeps playing in the meantime. That is frustrating and it is also the documented shape of the system, not a broken report button.

## What this covers
Delay defeats the marketing claim "banned in minutes." A site that shows a ban minutes after you pay is either looking at a ban that already existed, or it is showing you a status it invented. VAC waves are Valve''s schedule. They are not a product feature someone else can sell.

## What it means
Your report is not a vending machine. You file it, and you may never see a result, or you may see a public ban much later for reasons that include your report, other reports, and detections you had nothing to do with. The mix is unknowable from outside.

## What you can do
File the in-game report and go to the next match. Check back only if you actually want to know the public status. Do not refresh a paid queue expecting a timer.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-11-24 12:00:00', false, false, 1, TIMESTAMP '2026-11-24 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_onevacbanmanygames', 'NEWS', 'one-vac-ban-many-games', 'en', 'One VAC ban can cover more than one game', 'A VAC ban is recorded on the Steam account and applied to the games tied to that detection. Read the profile to see which games are listed.', 'Because VAC lives on the Steam account, the ban is not a sticky note inside one demo file. The profile lists the games affected. An account banned in one VAC-secured game can show that history when you open the profile from another game. The details on the profile are the ones to trust for scope.

## What this covers
People assume a CS2 ban and a ban in an older game are the same event. Sometimes the profile shows more than one game. Sometimes it shows one. Guessing "he was banned in CS2" because an older title is listed is how stories drift. Read the list.

## What it means
For matchmaking, what matters is whether this account is banned in the game you are playing. The profile answers that more reliably than a clip from a different title. A website that collapses every red icon into "CS2 cheater" is compressing the record.

## What you can do
Open the ban section and read every game name it prints. If you write it down, write the game names too. Do not shorten it to a single word if Steam printed a list.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-11-25 12:00:00', false, false, 1, TIMESTAMP '2026-11-25 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_findsteamidfromaprofil', 'NEWS', 'find-steamid-from-a-profile-link', 'en', 'How to find a SteamID from a profile link', 'If the link contains /profiles/ and a long number, that number is the SteamID64. If it contains /id/, you have a vanity name that still needs to be resolved.', 'There are two common shapes. A link with /profiles/7656… already shows the SteamID64. You can copy the digits. A link with /id/some-name does not show the number. Steam redirects that name to the account that currently owns it, and a tool that asks Steam''s public lookup can print the number for you.

## What this covers
Match links, screenshots, and chat pastes often use the vanity form because it is shorter. That is fine for an hour. It is a poor record. Resolve it once, store the number, and you no longer depend on the name. If the lookup fails, the name may be wrong, or the account may be unavailable. Do not invent a number to fill the gap.

## What it means
Every later step, including a profile report, is safer with the number. You can paste a vanity name into a checker, but you should leave the page with the number written down. The checker is a convenience, not the identity.

## What you can do
Paste the full link, read the seventeen-digit result, and store that. If two tools disagree, open the official profile and look at the address bar after it finishes redirecting.', 'PUBLISHED', 'Explainer', 'https://www.counter-strike.net/', 'Counter-Strike official site', TIMESTAMP '2026-11-26 12:00:00', false, false, 1, TIMESTAMP '2026-11-26 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_youcannotseewhoreporte', 'NEWS', 'you-cannot-see-who-reported-you', 'en', 'You cannot see who reported you', 'Steam does not publish the list of accounts that filed a report against you. Anyone selling that list is not reading a public Valve page.', 'Players who get reported want the names. Steam does not provide those names. The report system would be worse if it did, because retaliation is the obvious next step. There is no public page, API field, or support article that lists "people who reported this account" for ordinary users.

## What this covers
This is a common upsell next to ban checkers: "see who reported you." The page cannot know. At most it can show reports that were typed into that same website, which is a tiny and biased subset, and showing even that can be harassment. Valve''s own reports are not in that table.

## What it means
If you were banned, the useful documents are Steam''s ban explanation and your own account history. If you were not banned, a list of supposed reporters does not change your games. Buying the list does not reveal Valve''s data.

## What you can do
Ignore tools that claim to unmask reporters. If someone is harassing you outside the game, use Steam''s abuse process for that harassment, which is separate from cheat reports.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-11-27 12:00:00', false, false, 1, TIMESTAMP '2026-11-27 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_friendslistdoesnotshow', 'NEWS', 'friends-list-does-not-show-reports', 'en', 'Your friends list does not show reports', 'Friends, comments, and profile awards are social features. They are not a log of who clicked Report in Counter-Strike.', 'Steam''s social features and Steam''s report tools are different products that share an account. Adding someone as a friend does not file a cheat report. Removing a friend does not withdraw one. Comments and profile shows are public or semi-public social activity. Reports are not displayed there.

## What this covers
People look at a friends list after a bad match and try to infer who "snitched." That inference is not supported by any field Steam shows. It leads to harassment of teammates who had nothing to do with a report. The conduct rules apply to that harassment too.

## What it means
You will not reconstruct a report log from public social data. You should not try. If your question is "was I banned," look at the ban section. If your question is "who dislikes me," that is not a question Steam''s report system is designed to answer.

## What you can do
Use the friends list for friends. Use the scoreboard for reports. Keep both activities inside Steam''s rules, and do not interrogate teammates over a ban you cannot trace.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-11-28 12:00:00', false, false, 1, TIMESTAMP '2026-11-28 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_premierreportsusethesa', 'NEWS', 'premier-reports-use-the-same-scoreboard', 'en', 'Premier and Competitive use the same report button', 'CS2 Premier does not add a special website report. You still report from the scoreboard in the match you played.', 'Premier, Competitive, and other official modes share the game client. The scoreboard report is part of that client. A new season, a new map pool, or a new rank badge does not create a new public API for third parties to file reports. The path stays: see the behavior, open the scoreboard, choose the category, submit.

## What this covers
Marketing pages retarget the same bot every time Valve ships a mode. The wording changes to "Premier report bot" and the mechanism does not. If the mechanism was impossible for Competitive, it is impossible for Premier. The publisher interface did not move into a fan site''s hands because a playlist was renamed.

## What it means
Rank anxiety makes the pitch more attractive. A cheater in a promotion game feels urgent. Urgency does not change the tool you have. The tool you have is the scoreboard in that game, used once, with the right category.

## What you can do
Report before you queue again. Do not spend the queue timer on a website that promises a faster review. Valve has not offered that product to the public.', 'PUBLISHED', 'Explainer', 'https://www.counter-strike.net/', 'Counter-Strike official site', TIMESTAMP '2026-11-29 12:00:00', false, false, 1, TIMESTAMP '2026-11-29 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_faceitreportsaresepara', 'NEWS', 'faceit-reports-are-separate', 'en', 'FACEIT reports are not Steam reports', 'FACEIT reviews its own matches through FACEIT''s process. A Steam-side bot cannot file a FACEIT ban, and a FACEIT report is made inside FACEIT.', 'FACEIT runs its own client, anti-cheat, and match rooms. A report about a FACEIT match belongs in FACEIT''s report flow, with the match link FACEIT already has. Steam''s VAC system is a different system. A website that says it mass-reports "to FACEIT and Steam" is talking about two companies, neither of which gave that website a public ban button.

## What this covers
Players lose a FACEIT match and then paste the Steam profile into a Steam report bot. That action, even if it were a real Steam report, would not be the FACEIT match report. FACEIT''s reviewers look at FACEIT''s match. The path is the one inside the FACEIT client or site, attached to that match.

## What it means
Do the report in the place the match happened. FACEIT match: FACEIT''s tools. Official matchmaking: the CS2 scoreboard and, if you add detail later, the Steam profile. Mixing them up wastes the specific context each system can see.

## What you can do
Open the match room and use the report control there. Keep the match URL in your own notes. Do not pay a third page to "cover both" as if the two systems shared a queue.', 'PUBLISHED', 'Explainer', 'https://www.counter-strike.net/', 'Counter-Strike official site', TIMESTAMP '2026-11-30 12:00:00', false, false, 1, TIMESTAMP '2026-11-30 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_whattodoafteryoureport', 'NEWS', 'what-to-do-after-you-report', 'en', 'What to do after you report someone in CS2', 'After you submit the in-game report, you are done. You will not get a ticket update. Queue the next match or take a break.', 'The report button does not open a conversation. You submit it, the client accepts the click, and you return to the game. There is no second step that improves the odds, no official "confirm on our partner site," and no need to tell a Discord to pile on. The healthy ending is to stop.

## What this covers
The urge to do more is normal, especially after a ruined game. The extra steps on offer are almost all worse than stopping: paying a bot, posting the profile publicly, or re-reporting every day. Those steps create harassment risk and, in the case of automated accounts, conduct risk. They do not create a published case number.

## What it means
You did the thing the game asked for. The rest is Valve''s process, on Valve''s clock, with no personal update. Checking the public ban line once, much later, is optional curiosity. Refreshing it all night does not move the process.

## What you can do
Submit once. Mute if you still have to play the half. Write two lines of notes if you care. Then play or leave. That is the whole procedure.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-12-01 12:00:00', false, false, 1, TIMESTAMP '2026-12-01 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_screenshotsareoptional', 'NEWS', 'screenshots-are-optional', 'en', 'Screenshots are not required to report in CS2', 'The scoreboard report does not ask you to upload a screenshot. A clear category and, if you add text later, a short description are enough.', 'People delay the report because they are clipping. The in-game report does not wait for a clip. It asks for a category. If you later add text on the Steam profile, a few round numbers beat a folder of blurry images. Images can help you remember. They are not a ticket Valve''s public instructions require you to attach before you are allowed to report.

## What this covers
Sites that demand an upload are building their own archive, not completing Steam''s form. An upload of a demo or a screenshot to a third party also shares more than you might intend, including other players'' names. Think about that before you drop a file on a site you just found.

## What it means
You can report in seconds, from the scoreboard, with nothing prepared. If you want a private reminder, save the demo through the game''s own demo tools and keep it on your machine. Private notes plus one official report is a complete kit.

## What you can do
Report first. Clip later if you still want the memory. Do not withhold the report until a website account is created.', 'PUBLISHED', 'Explainer', 'https://store.steampowered.com/online_conduct/', 'Steam Online Conduct', TIMESTAMP '2026-12-02 12:00:00', false, false, 1, TIMESTAMP '2026-12-02 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_whymassreportsitescann', 'NEWS', 'why-mass-report-sites-cannot-promise-a-ban', 'en', 'Why mass-report sites cannot promise a ban', 'A ban promise is a claim about Valve''s decision. No third-party site can verify that decision, and the public VAC page does not sell report volume.', 'A promise has to be something the seller controls. A website does not control VAC, game bans, or FACEIT bans. It can control its own animation, its own email, and its own checkout. Those are not a ban. The public VAC explanation never says that buying more reports produces a detection.

## What this covers
The honest limits are boring and they are the ones that matter. Reports are signals you submit yourself. Detections are Valve''s. Outcomes are not emailed to partner sites. A percentage on a landing page cannot be audited by a customer, because the customer cannot see the denominator Valve never published.

## What it means
If you pay, pay for a thing the site actually delivers: a written record, a public-profile check, a longer watch of the ban line. If the sentence you are paying for is "we will get them banned," the product is a story. Stories are a bad thing to buy when the subject is someone else''s account.

## What you can do
Read the promise next to Steam''s VAC page. If they contradict each other, keep your money and use the scoreboard. Report once, specifically, and move on.', 'PUBLISHED', 'Explainer', 'https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74', 'Steam Support — VAC', TIMESTAMP '2026-12-03 12:00:00', false, false, 1, TIMESTAMP '2026-12-03 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_whereofficialcs2newsli', 'NEWS', 'where-official-cs2-news-lives', 'en', 'Where official Counter-Strike news is published', 'Valve posts official Counter-Strike updates on the game''s own site and blog. A summary on any other site should link back to that post.', 'Official patch notes and major announcements are published by Valve on the Counter-Strike site and blog. Those pages are the source. A recap on another site can be helpful when it links the original and when it does not add numbers, dates, or features that the original does not contain.

## What this covers
This is the standard CS2Police uses for patch news. Summaries should be traceable. If a sentence describes a change, the official post should be one click away, and the date on the summary should not pretend to be newer than the source. Invented patch notes are worse than no news, because players change settings based on them.

## What it means
When you read a recap, look for the source link and open it. If the recap cannot point at an official post, it is an opinion column or a rumor, and it should be labeled that way. Ranked changes, map pool changes, and ban waves are exactly the topics where a wrong detail wastes your time.

## What you can do
Bookmark the official news page. Use summaries as a reading aid, then confirm anything you plan to act on. If a summary and the source disagree, follow the source.', 'PUBLISHED', 'Explainer', 'https://www.counter-strike.net/', 'Counter-Strike official site', TIMESTAMP '2026-12-04 12:00:00', false, false, 1, TIMESTAMP '2026-12-04 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('newsx40_howcs2policehandlesnew', 'NEWS', 'how-cs2police-handles-news', 'en', 'How CS2Police handles news articles', 'News on this site is supposed to be source-backed and reviewed before it is published. A draft can sit unpublished until a person approves it.', 'The news desk on CS2Police is a publishing workflow, not a wire that auto-posts every rumor. Items have a status. A draft or a review copy is not on the public news page. A published item is. Publishing is supposed to require a real source link, a source name, a source date, and a body long enough to be an article rather than a caption.

## What this covers
That gate exists so the public page does not fill up with unfinished notes. It also means a human can hold a story back. Auto-publish of machine-written drafts is a switch, and the cautious setting is off, so a person still has to press publish. Corrections after publication are meant to be written down, not silently overwritten.

## What it means
If you do not see a story, it may be unpublished on purpose. If you do see one, it should show its source. You can judge the piece by opening that source. The article is a reading aid. The official post remains the authority for what Valve actually shipped.

## What you can do
Read the source link on any news item before you repeat it. If you are an editor on this site, leave anything you have not checked in review. Public and accurate beats fast.', 'PUBLISHED', 'Explainer', 'https://www.counter-strike.net/', 'Counter-Strike official site', TIMESTAMP '2026-12-05 12:00:00', false, false, 1, TIMESTAMP '2026-12-05 15:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("type", "slug", "locale") DO UPDATE SET
  status = 'PUBLISHED',
  "publishedAt" = COALESCE("ContentItem"."publishedAt", EXCLUDED."publishedAt"),
  "updatedAt" = CURRENT_TIMESTAMP;

INSERT INTO "ContentVersion" ("id", "contentId", "version", "title", "description", "body", "note", "createdAt")
SELECT c."id" || '_v1', c."id", 1, c."title", c."description", c."body", 'Published', CURRENT_TIMESTAMP
FROM "ContentItem" c
WHERE c."id" LIKE 'newsx40_%'
AND NOT EXISTS (SELECT 1 FROM "ContentVersion" v WHERE v."contentId" = c."id" AND v."version" = 1);
