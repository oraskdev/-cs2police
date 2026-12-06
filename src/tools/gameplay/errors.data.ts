/**
 * CS2 error and status messages with safe troubleshooting steps.
 *
 * Every `message` is copied from the game's own English localisation file (csgo_english.txt, mirrored by
 * SteamDatabase/GameTracking-CS2) or from Valve's release notes, checked on ERRORS_VERIFIED_ON; `key` is the
 * localisation key it came from. "<player>" replaces the game's name placeholder.
 * Steps are limited to actions Steam Support itself recommends (restart, verify files, check the network).
 * No registry edits, no disabling of anti-cheat or security software.
 */
export const ERRORS_VERIFIED_ON = "2026-12-06";

export type ErrorSource = { label: string; url: string };

export const SRC = {
  loc: { label: "CS2 English localisation file, csgo_english.txt (SteamDatabase/GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
  verify: { label: "Verify Integrity of Game Files — Steam Support", url: "https://help.steampowered.com/en/faqs/view/0C48-FCBD-DA71-93EB" },
  vac: { label: "Valve Anti-Cheat (VAC) System — Steam Support", url: "https://help.steampowered.com/en/faqs/view/571A-97DA-70E9-FF74" },
  vacDisconnect: { label: "Disconnected by VAC: You cannot play on secure servers — Steam Support", url: "https://help.steampowered.com/en/faqs/view/22C0-03D0-AE4B-04E8" },
  trusted: { label: "CS2 - Trusted Mode — Steam Support", url: "https://help.steampowered.com/en/faqs/view/09A0-4879-4353-EF95" },
  ports: { label: "Required Ports for Steam — Steam Support", url: "https://help.steampowered.com/en/faqs/view/2EA8-4D75-DA21-31EB" },
  notes: { label: "Counter-Strike 2 release notes (Valve)", url: "https://www.counter-strike.net/news/updates" },
  help: { label: "Counter-Strike 2 — Steam Support", url: "https://help.steampowered.com/en/wizard/HelpWithGame/?appid=730" },
} as const satisfies Record<string, ErrorSource>;

export const ERROR_CATEGORIES = [
  { id: "matchmaking", label: "Matchmaking" },
  { id: "connection", label: "Connection" },
  { id: "vac", label: "VAC & trusted mode" },
  { id: "steam", label: "Steam account" },
  { id: "server", label: "Server & kicks" },
  { id: "party", label: "Party & ranks" },
  { id: "demo", label: "Demos & replays" },
  { id: "client", label: "Game client" },
] as const;
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number]["id"];

export type ErrorEntry = {
  id: string;
  /** Exact in-game text. */
  message: string;
  /** Localisation key (or "release-notes"). */
  key: string;
  category: ErrorCategory;
  /** Extra search words. */
  tags: string[];
  meaning: string;
  causes: string[];
  /** Ordered: least invasive, officially documented steps first. */
  fixes: string[];
  /** Official page that documents the fix, where one exists. */
  official?: ErrorSource;
};

const RESTART_GAME = "Close Counter-Strike 2 completely and start it again.";
const RESTART_STEAM = "Exit Steam from the Steam menu (not just the window), start it again and relaunch the game.";
const VERIFY = "In your Steam Library, right-click Counter-Strike 2, choose Properties, then Installed Files, then Verify integrity of game files, and wait for it to finish.";
const UPDATE = "Let Steam finish any pending Counter-Strike 2 update (check the Downloads page), then restart the game.";
const STATUS = "Check whether the Counter-Strike and Steam services are having problems before changing anything on your side; if they are, wait and try again later.";
const REBOOT = "Restart your computer, then start Steam and the game again.";
const NETWORK = "Restart your router or modem, prefer a wired connection, and pause other downloads or streams while you play.";
const FIREWALL = "Make sure your firewall or router is not blocking Steam: Steam Support lists the ports Steam and its game traffic need.";
const VPN = "If you use a VPN or proxy, turn it off for the test and try again.";
const SUPPORT = "If it keeps happening, contact Steam Support from the Counter-Strike 2 help page and include the exact message.";
const NO_THIRD_PARTY = "Close programs that hook into or modify the game, and start CS2 normally: remove -insecure and -allow_third_party_software from the launch options if you added them.";
const WAIT = "Wait a minute and try again: this is often temporary on Valve’s side.";

export const ERRORS: ErrorEntry[] = [
  // ── VAC and trusted mode ────────────────────────────────────────────────
  { id: "vac-unable-verify", message: "VAC was unable to verify your game session.", key: "SFUI_QMM_ERROR_NotVacVerified", category: "vac", tags: ["vac", "verify", "game session", "matchmaking failed"],
    meaning: "Matchmaking will not start because Valve Anti-Cheat could not confirm that your running game is unmodified. It is not a ban and does not mean you were accused of cheating.",
    causes: ["The game or Steam was updated while running, or was started in a way that skipped VAC.", "Damaged or modified game files.", "Steam’s background service did not start correctly.", "Software that hooks into the game process."],
    fixes: [RESTART_GAME, RESTART_STEAM, VERIFY, REBOOT, NO_THIRD_PARTY, SUPPORT], official: SRC.verify },
  { id: "vac-unable-verify-party", message: "VAC was unable to verify the game session for <player>.", key: "SFUI_QMM_ERROR_X_NotVacVerified", category: "vac", tags: ["vac", "verify", "party", "lobby", "friend"],
    meaning: "The same check failed for the named member of your party, so the whole lobby cannot queue.",
    causes: ["That player’s game or Steam client needs a restart or has damaged files."],
    fixes: ["Ask the named player to restart Counter-Strike 2 and Steam.", "If it repeats, they should verify the integrity of their game files and restart their computer.", "Re-invite them and queue again."], official: SRC.verify },
  { id: "vac-cannot-play-secure", message: "You cannot play on secure servers for one of the following reasons: • An issue with your computer is blocking the VAC system. • You are unable to maintain a stable connection to the VAC system. • You are running software that is modifying the game or is incompatible with VAC.", key: "SFUI_DisconnectReason_VAC", category: "vac", tags: ["disconnected by vac", "secure servers", "kicked"],
    meaning: "You were disconnected because VAC could not keep verifying your game while you played. It is a disconnect, not a ban.",
    causes: ["Steam was not running with the rights it needs, or its service is damaged.", "An unstable connection to Steam.", "Software that modifies or interferes with the game."],
    fixes: [RESTART_STEAM, REBOOT, VERIFY, NO_THIRD_PARTY, "Follow the remaining steps in Steam Support’s article for this exact message.", SUPPORT], official: SRC.vacDisconnect },
  { id: "vac-challenge-timeout", message: "Valve Anti-Cheat challenge timed out.  Please ensure that you are not using any programs that may interfere with VAC, and confirm that Steam is correctly installed.", key: "GameUI_Disconnect_SteamTimeOut", category: "vac", tags: ["vac", "challenge", "timed out"],
    meaning: "The server asked your client to prove it is running VAC and did not get an answer in time.",
    causes: ["Connection problems between you and Steam.", "A damaged Steam installation or a program interfering with VAC."],
    fixes: [RESTART_STEAM, NETWORK, VERIFY, NO_THIRD_PARTY, SUPPORT], official: SRC.vacDisconnect },
  { id: "vac-denied", message: "Connection to server denied by VAC.", key: "GameUI_Disconnect_SteamDeny_BadAntiCheat", category: "vac", tags: ["vac", "denied", "secure"],
    meaning: "A VAC-secured server refused the connection because your client did not pass the anti-cheat check.",
    causes: ["The game was started in insecure mode or with third-party software allowed.", "VAC could not start for this session."],
    fixes: [RESTART_GAME, RESTART_STEAM, NO_THIRD_PARTY, VERIFY], official: SRC.vac },
  { id: "vac-banned-secure", message: "VAC banned from secure server", key: "GameUI_Disconnect_SteamVAC", category: "vac", tags: ["vac ban", "banned", "secure server"],
    meaning: "The account has a VAC ban that applies to this game, so VAC-secured servers reject it.",
    causes: ["A VAC ban on the account for this game or engine family."],
    fixes: ["Check your account’s ban status in Steam under Help, then Steam Support, then your account.", "Read Steam Support’s VAC article: Valve states that VAC bans are permanent and are not lifted by Support unless issued in error."], official: SRC.vac },
  { id: "vac-ban-on-record", message: "You have VAC ban on record.", key: "SFUI_QMM_ERROR_1_VacBanned", category: "vac", tags: ["vac banned", "matchmaking", "record"],
    meaning: "Official matchmaking will not accept the account because of a VAC ban.",
    causes: ["A VAC ban affecting Counter-Strike on this account."],
    fixes: ["Confirm the ban on your Steam account’s support page.", "Read Steam Support’s VAC article for what the ban covers. There is no workaround."], official: SRC.vac },
  { id: "invalid-signatures", message: "<player> has game files with invalid signatures and is not allowed to join VAC secure servers.", key: "SFUI_QMM_ERROR_X_InsecureBlocked", category: "vac", tags: ["invalid signatures", "trusted mode", "insecure"],
    meaning: "The named player’s game loaded files that are not signed by Valve, so they cannot join secure servers and the lobby cannot queue.",
    causes: ["The game was launched with -insecure or -allow_third_party_software.", "Modified or damaged game files."],
    fixes: ["The named player should remove -insecure and -allow_third_party_software from the game’s launch options and restart.", "They should then verify the integrity of their game files.", "Queue again once they are back in the lobby."], official: SRC.trusted },
  { id: "third-party-files", message: "Your game has loaded third party files which do not match the official Counter-Strike install. Please restart your game to play on official servers.", key: "SFUI_DisconnectReason_OnClientPureFilesDirty", category: "vac", tags: ["third party files loaded", "pure", "workshop", "restart"],
    meaning: "During this session the game loaded content that differs from the official files, for example from a community server or workshop map. Official servers require a clean session.",
    causes: ["You played on a community server or loaded custom content earlier in the same session.", "Modified files in the game folder."],
    fixes: [RESTART_GAME, "If it appears on a fresh start, verify the integrity of game files.", "Remove custom files you added to the game folder."], official: SRC.verify },
  { id: "party-must-restart", message: "<player> must restart their game before playing on official servers.", key: "SFUI_QMM_ERROR_X_PureFileStateDirty", category: "vac", tags: ["restart", "party", "third party files"],
    meaning: "The named party member’s session has loaded non-official files, so they need a fresh start before the lobby can queue.",
    causes: ["They played custom content earlier in the session."],
    fixes: ["Ask the named player to restart Counter-Strike 2 and rejoin the lobby."] },
  { id: "trusted-only", message: "You have been kicked because the game server only allows Trusted accounts.", key: "SFUI_DisconnectReason_OfficialBan", category: "vac", tags: ["trusted", "untrusted", "kicked"],
    meaning: "The server accepts only accounts in good standing and yours is currently flagged as untrusted.",
    causes: ["A ban or untrusted flag on the account."],
    fixes: ["Check the account’s ban status on your Steam Support account page.", SUPPORT], official: SRC.help },
  { id: "vac-live", message: "VAC Live has detected a cheater and ended the match. This match will not affect your Skill Rating.", key: "SFUI_match_abort_match_vac_live", category: "vac", tags: ["vac live", "match cancelled", "cheater"],
    meaning: "Valve’s live anti-cheat banned a player in the match and ended it. The message does not say who, and your rating is not affected.",
    causes: ["Another player in the match was banned while it was in progress."],
    fixes: ["Nothing to fix. Queue for a new match."], official: SRC.notes },

  // ── Matchmaking ─────────────────────────────────────────────────────────
  { id: "failed-reach-official", message: "Failed to reach any official servers.", key: "SFUI_UserAlert_Unreachable", category: "matchmaking", tags: ["official servers", "unreachable", "ping", "relay"],
    meaning: "Your game could not get a ping to any of Valve’s server regions, so it cannot place you in a match.",
    causes: ["Valve’s network or a region is down or under maintenance.", "Your connection, firewall or router is blocking the UDP traffic Steam’s relay network uses.", "A VPN or proxy."],
    fixes: [STATUS, RESTART_GAME, RESTART_STEAM, NETWORK, VPN, FIREWALL], official: SRC.ports },
  { id: "no-network-config", message: "Unable to fetch network configuration by HTTPS.  Check your Internet connection and firewall configuration.", key: "SFUI_UserAlert_Unreachable_NoConfig", category: "matchmaking", tags: ["network configuration", "https", "firewall"],
    meaning: "The game could not download the list of Valve relay servers, which it needs before it can measure pings.",
    causes: ["No internet access, or a DNS problem.", "A firewall, proxy or security product blocking the game’s HTTPS requests."],
    fixes: ["Check that other websites and Steam’s store load.", RESTART_STEAM, NETWORK, VPN, FIREWALL], official: SRC.ports },
  { id: "no-relays-ever", message: "All attempts to ping any relay in the worldwide network via UDP have failed.  This could be caused by firewall or MTU.", key: "SFUI_UserAlert_Unreachable_NoRelaysEver", category: "matchmaking", tags: ["udp", "relay", "mtu", "firewall"],
    meaning: "The relay list downloaded, but no UDP ping to any relay ever got through.",
    causes: ["UDP traffic blocked by a firewall, router, workplace or campus network.", "An unusual MTU setting on the router or VPN."],
    fixes: [NETWORK, VPN, FIREWALL, "Try a different network (for example a phone hotspot) once to confirm whether your usual network is the cause.", "If only your usual network fails, ask your internet provider or network administrator about blocked UDP traffic."], official: SRC.ports },
  { id: "no-relays-now", message: "Connectivity has been interrupted, and we are no longer able to ping any relay in the worldwide relay network via UDP.", key: "SFUI_UserAlert_Unreachable_NoRelaysNow", category: "matchmaking", tags: ["connectivity interrupted", "udp", "relay"],
    meaning: "Pings worked earlier in this session and then stopped, so your connection dropped or changed.",
    causes: ["A temporary loss of internet connection.", "The network changed (Wi-Fi roaming, VPN reconnecting)."],
    fixes: ["Wait a few seconds; the game retries by itself.", NETWORK, VPN, RESTART_GAME] },
  { id: "no-acceptable-ping", message: "Failed to locate official game servers with acceptable ping.", key: "SFUI_QMM_ERROR_FailedToPingServers", category: "matchmaking", tags: ["acceptable ping", "max ping", "official servers"],
    meaning: "No official region answered within your Max Acceptable Matchmaking Ping setting. The longer version of the message tells you to raise that setting.",
    causes: ["Your maximum acceptable ping is set lower than your real ping to the nearest region.", "A nearby region is offline or your route to it is poor."],
    fixes: ["Open Settings, then Game, and raise Max Acceptable Matchmaking Ping, then search again.", STATUS, NETWORK, VPN] },
  { id: "not-logged-in-mm", message: "You are not logged in to Counter-Strike matchmaking service.", key: "SFUI_QMM_ERROR_1_NotLoggedIn", category: "matchmaking", tags: ["not logged in", "matchmaking service", "game coordinator"],
    meaning: "The game has no session with Valve’s Counter-Strike backend, which handles matchmaking, inventory and lobbies.",
    causes: ["Valve’s Counter-Strike network or Steam is having problems.", "Steam lost its connection or is in offline mode.", "The game needs an update."],
    fixes: [STATUS, "Check that Steam itself is online (Steam menu, Go Online).", RESTART_GAME, RESTART_STEAM, UPDATE] },
  { id: "connecting-cs-network", message: "Connecting to the Counter-Strike network...", key: "Store_Connecting_ToGc", category: "matchmaking", tags: ["connecting", "counter-strike network", "stuck", "inventory unavailable"],
    meaning: "The main menu is still logging you in to Valve’s Counter-Strike backend. Until it finishes, matchmaking, inventory, lobbies and the store are unavailable.",
    causes: ["Valve-side outage or maintenance (often around game updates).", "Steam is offline or has just reconnected."],
    fixes: ["Wait a minute or two: it normally connects by itself.", STATUS, RESTART_GAME, RESTART_STEAM] },
  { id: "client-needs-update", message: "Cannot begin matchmaking because your client needs to update, please restart.", key: "SFUI_QMM_ERROR_ClientUpdateRequired", category: "matchmaking", tags: ["update", "restart", "out of date"],
    meaning: "A new game version was released while your game was open.",
    causes: ["Counter-Strike 2 was updated after you started it."],
    fixes: ["Close the game.", UPDATE, "If Steam shows no update, restart Steam so it checks again."] },
  { id: "beta-mismatch", message: "Cannot begin matchmaking because your client is running Counter-Strike beta version, please opt out of Counter-Strike beta version and restart.", key: "SFUI_QMM_ERROR_ClientBetaVersionMismatch", category: "matchmaking", tags: ["beta", "opt out", "branch"],
    meaning: "Your installation is on a beta branch, which cannot join normal matchmaking.",
    causes: ["A beta branch is selected for Counter-Strike 2 in Steam."],
    fixes: ["In your Steam Library, right-click Counter-Strike 2, choose Properties, then Betas, and set Beta Participation to None.", "Let Steam download the public version, then start the game."] },
  { id: "mm-unavailable", message: "Matchmaking unavailable, retrying...", key: "SFUI_QMM_State_find_unavailable", category: "matchmaking", tags: ["matchmaking unavailable", "retrying"],
    meaning: "The matchmaking service is not answering at the moment; the game keeps retrying by itself.",
    causes: ["Valve’s matchmaking service is down, overloaded or being updated."],
    fixes: [WAIT, STATUS, "If the services are healthy and it lasts more than a few minutes, restart the game and Steam."] },
  { id: "mm-pool-slot", message: "Failed to allocate a slot in matchmaking pool.", key: "SFUI_QMM_ERROR_FailedToSetupSearchData", category: "matchmaking", tags: ["matchmaking pool", "slot"],
    meaning: "The matchmaking service could not add your search to the queue.",
    causes: ["A temporary matchmaking service problem."],
    fixes: ["Start the search again.", STATUS, RESTART_GAME] },
  { id: "failed-accept", message: "A match was found for you, but you failed to accept it. You have been removed from the matchmaking queue.", key: "SFUI_QMM_ERROR_1_FailReadyUp", category: "matchmaking", tags: ["failed to accept", "accept", "ready up"],
    meaning: "The Accept button was not pressed in time, so you were taken out of the queue.",
    causes: ["You were away from the game or it was minimised when the match was found.", "The game was frozen or loading at that moment."],
    fixes: ["Queue again and stay ready to press Accept.", "Keep the game in focus with sound on so you hear the match-found alert."] },
  { id: "failed-connect-match", message: "Failed to connect to the match.", key: "SFUI_QMM_ERROR_NoOngoingMatch", category: "matchmaking", tags: ["connect to the match", "reconnect"],
    meaning: "The game tried to join or rejoin a matchmaking game and could not.",
    causes: ["The match has already ended.", "A connection problem between you and the game server."],
    fixes: ["Return to the main menu and use Reconnect if it is offered.", NETWORK, RESTART_GAME] },
  { id: "ongoing-match", message: "You have an ongoing match that you should rejoin from the Main Menu.", key: "SFUI_QMM_ERROR_1_OngoingMatch", category: "matchmaking", tags: ["ongoing match", "rejoin", "reconnect"],
    meaning: "You are still registered in a match that has not finished, so you cannot search for a new one.",
    causes: ["You disconnected from or left a competitive match that is still being played."],
    fixes: ["Go to the main menu and press Reconnect.", "If you choose to abandon instead, the game applies a competitive matchmaking cooldown."] },
  { id: "cooldown", message: "You are in cooldown and cannot participate in competitive matchmaking yet.", key: "SFUI_QMM_ERROR_1_PenaltySeconds", category: "matchmaking", tags: ["cooldown", "competitive cooldown", "timer"],
    meaning: "The account has a temporary matchmaking cooldown. The main menu shows the reason and the time remaining.",
    causes: ["Abandoning or failing to reconnect to a match.", "Being kicked from too many matches, or team damage and team kills.", "Other reasons listed on the main-menu banner."],
    fixes: ["Read the reason and timer on the main-menu cooldown banner.", "Wait for the timer to end. The game itself warns that subsequent cooldowns may be longer."], official: SRC.help },
  { id: "premier-season-over", message: "Premier season has ended. Please wait until the next Premier season begins.", key: "SFUI_QMM_ERROR_PremierSeasonOver", category: "matchmaking", tags: ["premier", "season ended"],
    meaning: "Premier matchmaking is closed between seasons.",
    causes: ["The current Premier season has finished and the next has not started."],
    fixes: ["Play Competitive or another mode until the new season is announced in the release notes."], official: SRC.notes },

  // ── Party and ranks ─────────────────────────────────────────────────────
  { id: "rating-too-far", message: "CS Ratings of players in your party are too far apart to participate in matchmaking together.", key: "SFUI_QMM_ERROR_PremierRatingLargeDelta", category: "party", tags: ["cs rating", "too far apart", "premier", "party"],
    meaning: "Premier limits how different the CS Ratings inside one party can be.",
    causes: ["The highest- and lowest-rated players in the lobby are too far apart."],
    fixes: ["Queue with players closer to your rating.", "A variant of this message says the limit does not apply to a full team of five.", "Play a mode without this restriction together."] },
  { id: "skillgroup-too-far", message: "Competitive Skill Groups of players in your party are too far apart to participate in competitive matchmaking unless you play with a full team of five players.", key: "SFUI_QMM_ERROR_SkillGroupLargeDelta", category: "party", tags: ["skill group", "rank", "too far apart", "five players"],
    meaning: "Competitive limits the rank spread in parties of fewer than five.",
    causes: ["Party members’ Skill Groups on the selected map are too far apart."],
    fixes: ["Fill the lobby to five players, as the message says.", "Or queue with players nearer your Skill Group."] },
  { id: "four-stack", message: "Cannot begin matchmaking because 4-person lobbies are not allowed in this mode.", key: "SFUI_QMM_ERROR_PartyDenied4", category: "party", tags: ["4 players", "four stack", "lobby"],
    meaning: "This mode does not accept parties of exactly four players.",
    causes: ["Your lobby has four players."],
    fixes: ["Add a fifth player or queue with three or fewer."] },
  { id: "lobby-timeout", message: "The lobby timed out connecting to the servers.  Please check your network connection and try again.", key: "SFUI_LobbyDisconnectError_CreateLobbyFailed", category: "party", tags: ["lobby", "timed out", "party"],
    meaning: "Creating or joining the party lobby did not complete in time.",
    causes: ["Steam or the Counter-Strike network is slow or unavailable.", "A problem with your connection."],
    fixes: ["Try again.", STATUS, RESTART_STEAM, NETWORK] },

  // ── Steam account ───────────────────────────────────────────────────────
  { id: "steam-auth-failed", message: "Steam authorization failed.  You must be connected to Steam to make the initial connection to the game server.", key: "GameUI_Disconnect_SteamDropped", category: "steam", tags: ["steam authorization", "connected to steam"],
    meaning: "The server could not confirm your Steam login when you connected.",
    causes: ["Steam is offline or lost its connection.", "Steam itself is having an outage."],
    fixes: ["Check that Steam is online (Steam menu, Go Online).", STATUS, RESTART_STEAM] },
  { id: "no-steam-logon", message: "No Steam logon", key: "GameUI_Disconnect_SteamLogon", category: "steam", tags: ["no steam logon", "kicked", "steam connection"],
    meaning: "During the match the server lost confirmation that you are logged in to Steam, and dropped you.",
    causes: ["Your Steam client lost its connection for a moment.", "Steam maintenance or an outage."],
    fixes: ["Reconnect to the match from the main menu.", STATUS, RESTART_STEAM, NETWORK] },
  { id: "steam-in-use", message: "This Steam account is being used in another location", key: "GameUI_Disconnect_SteamInUse", category: "steam", tags: ["another location", "logged in elsewhere", "account in use"],
    meaning: "The same Steam account started playing from another device, which ended this session.",
    causes: ["You or someone else signed in and launched a game on another computer.", "If that was not you, someone else may know your password."],
    fixes: ["Close the game on the other device.", "If you do not recognise the other session, change your Steam password and make sure Steam Guard is enabled."], official: SRC.help },
  { id: "steam-ownership", message: "Unable to verify game ownership on this Steam account.", key: "GameUI_Disconnect_SteamOwnership", category: "steam", tags: ["ownership", "license"],
    meaning: "Steam could not confirm to the server that this account is allowed to play the game.",
    causes: ["A temporary Steam problem.", "Steam is in offline mode or a different account is signed in."],
    fixes: ["Check which account is signed in to Steam and that it is online.", RESTART_STEAM, STATUS] },
  { id: "steam-ticket-invalid", message: "Steam user ticket is invalid", key: "GameUI_Disconnect_SteamTicket", category: "steam", tags: ["ticket", "invalid ticket", "auth"],
    meaning: "The login ticket your game presented to the server was rejected by Steam.",
    causes: ["A stale Steam session, often after Steam reconnects or the PC wakes from sleep."],
    fixes: [RESTART_GAME, RESTART_STEAM] },
  { id: "steam-denied", message: "Connection to server denied by Steam.", key: "GameUI_Disconnect_SteamDeny_Misc", category: "steam", tags: ["denied by steam"],
    meaning: "Steam refused to authorise this connection without giving a more specific reason.",
    causes: ["A temporary Steam authentication problem."],
    fixes: [RESTART_GAME, RESTART_STEAM, STATUS] },
  { id: "cannot-talk-steam", message: "Counter-Strike cannot talk to Steam. Restart the game and try again.", key: "SFUI_Workshop_Error_NoSteam", category: "steam", tags: ["no steam connection", "workshop"],
    meaning: "The game lost its link to the Steam client, so features that go through Steam (such as the Workshop) are unavailable.",
    causes: ["Steam was closed, restarted or updated while the game was running."],
    fixes: [RESTART_GAME, RESTART_STEAM] },
  { id: "inventory-failed", message: "Failed to retrieve your items from the server.  Please try to access your Inventory at a later time.", key: "SFUI_InvError_InvValid_Error", category: "steam", tags: ["inventory", "items", "loadout"],
    meaning: "The game could not load your inventory from Valve’s item servers. Your items are not lost.",
    causes: ["The Counter-Strike network or Steam inventory service is unavailable."],
    fixes: [WAIT, STATUS, RESTART_GAME] },

  // ── Connection ──────────────────────────────────────────────────────────
  { id: "unable-establish", message: "Unable to establish a connection with the gameserver.", key: "GameUI_Disconnect_TimedOut", category: "connection", tags: ["unable to establish", "gameserver", "timed out"],
    meaning: "Your game never received an answer from the server it tried to join.",
    causes: ["The server is offline, full of traffic or has moved.", "Your connection or firewall blocks the route to it."],
    fixes: ["Try once more, then try a different server or match.", STATUS, NETWORK, VPN, FIREWALL], official: SRC.ports },
  { id: "server-timed-out", message: "Your connection to the server has timed out.", key: "SFUI_DisconnectReason_DisconnectedFromServer", category: "connection", tags: ["timed out", "timeout", "disconnected"],
    meaning: "You were in a game and the server stopped hearing from you (or you from it) for too long.",
    causes: ["A drop in your internet connection.", "A problem on the server or along the route."],
    fixes: ["Reconnect from the main menu if it was a matchmaking game.", NETWORK, VPN] },
  { id: "many-relays", message: "Lost connection, even after trying several relays in different geographic locations.  The most likely cause is a problem with your Internet connection.", key: "GameUI_Disconnect_LocalProblem_ManyRelays", category: "connection", tags: ["relays", "lost connection", "internet"],
    meaning: "The game tried several of Valve’s relay locations and none worked, which points at your own connection rather than one server.",
    causes: ["Your internet connection dropped or is losing many packets."],
    fixes: [NETWORK, "Check whether other devices on the same network are also offline.", VPN, "Reconnect to the match once the connection is back."] },
  { id: "network-config-cdn", message: "Check your Internet connection.  Unable to download the network configuration from CDN.", key: "GameUI_Disconnect_LocalProblem_NetworkConfig", category: "connection", tags: ["cdn", "network configuration"],
    meaning: "The game could not download Valve’s relay configuration, so it could not route the connection.",
    causes: ["No internet access or a DNS failure.", "Security software or a proxy blocking the download."],
    fixes: ["Check that websites load in a browser.", RESTART_STEAM, NETWORK, VPN, FIREWALL], official: SRC.ports },
  { id: "local-problem", message: "Disconnected.  It looks like there may be problem with your Internet connection.", key: "GameUI_Disconnect_LocalProblem_Other", category: "connection", tags: ["internet connection", "disconnected"],
    meaning: "The networking layer judged that the failure was on your side of the connection.",
    causes: ["Packet loss, Wi-Fi drop-outs or a brief outage."],
    fixes: [NETWORK, VPN, "Reconnect to the match."] },
  { id: "remote-timeout", message: "The game stopped receiving communications from the remote host.", key: "GameUI_Disconnect_RemoteProblem_Timeout", category: "connection", tags: ["remote host", "stopped receiving"],
    meaning: "Your connection looked healthy but the server went silent, so the problem is more likely at the server’s end.",
    causes: ["The game server crashed, restarted or lost its own connection."],
    fixes: ["Try to reconnect.", STATUS, "If it only happens on one community server, the server operator has to fix it."] },
  { id: "remote-timeout-connecting", message: "After several attempts to connect, the server did not respond.", key: "GameUI_Disconnect_RemoteProblem_TimeoutConnecting", category: "connection", tags: ["did not respond", "connecting"],
    meaning: "The server never answered any connection attempt.",
    causes: ["The server is offline or its address is wrong.", "Traffic to it is blocked."],
    fixes: ["Check the server address or pick another server.", STATUS, VPN, FIREWALL] },
  { id: "delta-ticks", message: "Client delta ticks out of order", key: "GameUI_Disconnect_BadClientDeltaTick", category: "connection", tags: ["delta ticks", "out of order"],
    meaning: "The server received your client’s updates in an order it does not allow and disconnected you. Valve added server settings in November 2024 to help diagnose configurations that cause this.",
    causes: ["A client or network configuration that makes updates arrive out of order (Valve’s wording: “configurations causing delta ticks out of order disconnects”)."],
    fixes: ["Reconnect to the match.", "If you changed network-related console settings or launch options, return them to default and restart the game.", VPN, NETWORK], official: SRC.notes },

  // ── Server and kicks ────────────────────────────────────────────────────
  { id: "client-out-of-date", message: "Your client is out of date.", key: "GameUI_ServerRejectOldProtocol", category: "server", tags: ["out of date", "update", "version"],
    meaning: "The server runs a newer game version than your client.",
    causes: ["An update was released and your game has not installed it yet."],
    fixes: ["Close the game.", UPDATE, "If no update appears, restart Steam."] },
  { id: "server-out-of-date", message: "Server is out of date.", key: "GameUI_ServerRejectNewProtocol", category: "server", tags: ["server out of date", "version", "community server"],
    meaning: "Your game is newer than the server. This is common on community servers for a short time after an update.",
    causes: ["The server has not been updated yet."],
    fixes: ["Nothing to change on your side: join another server or wait for the operator to update."] },
  { id: "server-shutdown", message: "Disconnected from gameserver.  The gameserver is shutting down.", key: "GameUI_Disconnect_ServerShutdown", category: "server", tags: ["shutting down", "gameserver"],
    meaning: "The server was stopped or restarted, often for an update.",
    causes: ["A server restart or game update."],
    fixes: ["Try to reconnect after a minute.", UPDATE] },
  { id: "server-full", message: "Server is full.", key: "GameUI_ServerRejectServerFull", category: "server", tags: ["full", "slots"],
    meaning: "Every player slot on the server is taken.",
    causes: ["The server reached its player limit."],
    fixes: ["Retry in a moment or choose another server."] },
  { id: "bad-password", message: "Bad password rejected by server.", key: "GameUI_ServerRejectBadPassword", category: "server", tags: ["password", "private server"],
    meaning: "The server is password-protected and the password sent was missing or wrong.",
    causes: ["A private server or a mistyped password."],
    fixes: ["Ask the server owner for the current password and enter it exactly, including upper and lower case."] },
  { id: "pure-mismatch", message: "Pure server: client file does not match server.", key: "GameUI_Disconnect_PureServer_Mismatch", category: "server", tags: ["pure server", "file does not match"],
    meaning: "The server requires unmodified game files and found one of yours that differs.",
    causes: ["A damaged or modified game file.", "An update that has not finished installing."],
    fixes: [UPDATE, VERIFY, "Remove custom files you added to the game folder, then restart the game."], official: SRC.verify },
  { id: "kicked-idle", message: "You have been kicked due to inactivity.", key: "SFUI_DisconnectReason_Idle", category: "server", tags: ["afk", "inactivity", "idle", "kicked"],
    meaning: "The server removed you for being idle for too long.",
    causes: ["No movement or input for an extended period."],
    fixes: ["Reconnect from the main menu if it was a matchmaking game.", "Being removed from competitive matches can lead to a cooldown, so avoid queueing when you may have to step away."] },
  { id: "kicked-teamkill", message: "You have been kicked for killing too many teammates.", key: "SFUI_DisconnectReason_TeamKilling", category: "server", tags: ["team kill", "teammates", "kicked"],
    meaning: "The server’s automatic rule removed you after too many team kills.",
    causes: ["Repeated team kills, deliberate or accidental (grenades and fire count)."],
    fixes: ["Nothing to fix technically. A competitive cooldown may follow; the main menu shows the reason and timer."] },
  { id: "kicked-teamdamage", message: "You have been kicked for doing too much damage to your teammates.", key: "SFUI_DisconnectReason_TeamHurting", category: "server", tags: ["team damage", "teammates", "kicked"],
    meaning: "The server’s automatic rule removed you after too much damage to teammates.",
    causes: ["Accumulated friendly-fire damage, including from Molotovs and HE grenades."],
    fixes: ["Nothing to fix technically. A competitive cooldown may follow; the main menu shows the reason and timer."] },

  // ── Demos and replays ───────────────────────────────────────────────────
  { id: "demo-incompatible", message: "Demo file is incompatible with this game version.", key: "GameUI_Disconnect_ReplayIncompatible", category: "demo", tags: ["demo", "incompatible", "playdemo", "old demo"],
    meaning: "The demo was recorded on a game version the current client cannot play back. CS:GO (Source 1) demos cannot be played in CS2 at all.",
    causes: ["The demo is from CS:GO or from a much older CS2 build.", "The file is damaged or incomplete."],
    fixes: ["Check the demo’s format and build with an offline header reader before trying again.", "Download the demo again if it may be incomplete.", "There is no supported way to convert old demos; recent matches play back most reliably."] },
  { id: "match-playback-error", message: "Error encountered while starting match playback from Counter-Strike Match Sharing servers. It is possible that the match has expired, failed to get downloaded properly, or the downloaded file is corrupt. Please delete the corrupt download and re-download the match.", key: "SFUI_GameUI_MatchDlCorrupt2", category: "demo", tags: ["match sharing", "playback", "corrupt download", "watch"],
    meaning: "The replay you tried to watch from Your Matches could not be opened.",
    causes: ["The download was interrupted or the file is corrupt.", "The replay has expired on Valve’s servers."],
    fixes: ["In Watch, then Your Matches, delete the downloaded replay and download it again, as the message says.", "If it will not download again, the replay has probably expired."] },
  { id: "match-expired", message: "Failed to download match from Counter-Strike Match Sharing servers because match replay has already expired.", key: "SFUI_GameUI_MatchDlStartExpired", category: "demo", tags: ["expired", "match sharing", "replay", "download"],
    meaning: "Valve only keeps match replays for a limited time and this one is no longer available.",
    causes: ["The match is too old."],
    fixes: ["Nothing can restore an expired replay. Download matches you want to keep soon after playing them."] },
  { id: "match-sharecode", message: "Failed to validate Counter-Strike Match Sharing access code.", key: "SFUI_GameUI_MatchDlCode", category: "demo", tags: ["share code", "access code", "match sharing"],
    meaning: "The match share code was not accepted.",
    causes: ["The code was copied incompletely or is not a match share code.", "The match has expired."],
    fixes: ["Copy the complete share code again and retry.", WAIT] },

  // ── Game client ─────────────────────────────────────────────────────────
  { id: "shader-compile", message: "FATAL ERROR: Failed to on-demand compile shader", key: "release-notes", category: "client", tags: ["fatal error", "shader", "crash", "gpu"],
    meaning: "The game could not build a graphics shader and closed. Valve’s 30 April 2026 release notes list a fix for this error on some older GPUs.",
    causes: ["An outdated game build.", "An old or unsupported graphics driver."],
    fixes: [UPDATE, "Install the current graphics driver from your GPU manufacturer.", VERIFY, SUPPORT], official: SRC.notes },
  { id: "build-mismatch-fatal", message: "The client may produce a fatal error message when attempting to connect to a server running a different build.", key: "release-notes", category: "client", tags: ["fatal error", "different build", "beta", "version mismatch"],
    meaning: "This is a note Valve attached to several April 2026 updates rather than an on-screen string: a fatal error while joining can simply mean the server and your client are on different builds.",
    causes: ["Your game or the server has not been updated to the same build."],
    fixes: [UPDATE, "Join a different server, or wait for the server operator to update."], official: SRC.notes },
];
