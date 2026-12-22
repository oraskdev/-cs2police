/** Original worked examples keyed by the exact English page that renders them. */
type Note = { title: string; text: string; href: string; label: string; timing?: boolean };
export const fieldNotes: Record<string, Note> = {
  "/guides/nvidia-reflex-and-amd-anti-lag-in-cs2": {
    title: "Test Boost without changing your frame cap", timing: true,
    text: "Save a demo and pick a 30-second passage with a smoke and several players on screen. Warm it up once. Run Enabled, then Enabled + Boost, then Enabled again at the same cap and resolution. If the two Enabled runs disagree as much as Boost does, repeat the test. Frame time can reveal stutter. It cannot confirm Frame Warp or measure click-to-display latency.",
    href: "/guides/how-to-show-fps-and-network-stats-in-cs2", label: "Turn on frame-time telemetry",
  },
  "/guides/vac-ban-vs-game-ban": {
    title: "Read a profile with one game ban and zero VAC bans",
    text: "A public profile with these counts shows a game ban. The counts alone identify neither the game nor the reason. Even if CS2 is the only game visible on that profile, do not label it a CS2 VAC ban. For your own account, compare the account alert in Steam with the public record before deciding where to ask for help.",
    href: "/steam-game-ban-checker", label: "Compare public game and VAC ban counts",
  },
  "/news/when-major-coaches-can-speak-during-cs2-matches": {
    title: "Check the match clock before sharing a clip",
    text: "A broadcast can show a replay of a coach during a live round. Rewind to the last timeout graphic, compare the round number and score with the player cameras, and look for the return to live play. A shot of a coach talking does not establish when the team heard them. Keep the full sequence if you want an organizer to review it.",
    href: "/esports", label: "Find the match and tournament",
  },
  "/cs2-report-bot": {
    title: "What to save from a suspicious round",
    text: "Suppose a player tracks you through a smoke in round 12. Save the match, round, clock and location. Watch the preceding seconds from their perspective for a teammate’s call, a visible radar ping or a sound cue. If the play still looks suspicious, describe the movement you observed and submit one in-game report. A later ban on the account cannot prove your report caused it.",
    href: "/guides/how-to-report-a-cheater-in-cs2", label: "Follow the in-game reporting steps",
  },
  "/guides/cs2-video-settings-explained": {
    title: "Separate a resolution problem from an effects problem",
    text: "Pick a stationary view on a practice map. Capture frame time with a clear view and again while a smoke blooms. Repeat at a lower resolution with the same effects settings. A large gain in both views points toward pixel workload. If only the smoke causes spikes, isolate the effects options one at a time before lowering every setting.",
    href: "/guides/cs2-stretched-resolution-guide", label: "Check scaling and aspect ratio",
  },
  "/cs2-crosshair-generator": {
    title: "Check your crosshair on three backgrounds",
    text: "Save the current crosshair code first. Try the new one against a bright wall, a dark doorway and a teammate’s model at distance. If the center disappears only on the wall, test an outline before enlarging the whole crosshair. If the lines cover the target’s head, shorten them while keeping the gap fixed. Repeat on the resolution you actually use.",
    href: "/guides/cs2-video-settings-explained", label: "Check display settings that affect the preview",
  },
  "/news/singapore-major-720hz-oled-monitor-settings": {
    title: "What 720 Hz can display at 360 FPS", timing: true,
    text: "A 720 Hz panel starts a refresh about every 1.39 ms. At a steady 360 FPS, a game produces a new frame about every 2.78 ms. That gives two refresh opportunities per rendered frame on average. A faster display cannot supply a missing game frame. Check the active refresh rate in Windows as well as the frame rate in the game.",
    href: "/guides/cs2-monitor-and-refresh-rate-setup", label: "Verify your monitor’s active mode",
  },
  "/guides/best-cs2-settings-for-fps": {
    title: "Compare a busy round with an empty map", timing: true,
    text: "Use the same demo segment for every run. Record a quiet stretch and a site take separately. A setting that takes an empty map from 400 to 500 FPS saves 0.5 ms per frame. Moving a busy fight from 100 to 125 FPS saves 2 ms. Both are 25% gains, but the second change saves four times as much time per frame.",
    href: "/guides/nvidia-reflex-and-amd-anti-lag-in-cs2", label: "Compare Reflex and Anti-Lag settings",
  },
  "/guides/cs2-audio-settings-guide": {
    title: "Check directional audio without seeing the route",
    text: "Ask a teammate to walk or run the same surface on either side of you in a private lobby. Face a wall and call left or right before they tell you the route. Record ten attempts, then change just one setting and repeat with the order shuffled. Keep volume at a comfortable fixed level. Save the setup that helps you place the sound consistently.",
    href: "/maps", label: "Choose a map and agree on callouts",
  },
  "/guides/cs2-sub-tick-explained": {
    title: "Why two actions can share a video frame",
    text: "A recording at 60 FPS samples the scene roughly every 16.67 ms. A movement release and a shot 5 ms apart can appear together in one recorded frame. Stepping through that clip cannot establish the exact order the server received or processed the inputs. Use it to review positioning and timing over several frames instead.",
    href: "/cs2-frame-time-calculator", label: "Convert recording FPS to milliseconds",
  },
  "/guides/what-to-do-if-you-are-falsely-banned-or-reported": {
    title: "Verify the warning before responding",
    text: "If a stranger says they accidentally reported you, close the chat and open Steam directly. Check for an account alert there. A screenshot from the sender does not establish a restriction. Keep the original message for an impersonation report, and never move items to a supposed verification account. If Steam shows a restriction, copy its exact wording before looking for help.",
    href: "/guides/vac-ban-vs-game-ban", label: "Identify the restriction Steam shows",
  },
  "/commands/plus-jump": {
    title: "Restore Space without losing a custom bind",
    text: "In a practice lobby, enter bind space to read the current assignment and save the result. Enter bind space +jump and test one tap, a hold and a release. If you typed +jump directly into the console, enter -jump to release it. Restore the saved assignment after the test if Space previously ran another action.",
    href: "/commands/bind", label: "Read and restore a key binding",
  },
  "/guides/cs2-ranks-explained": {
    title: "Why your friend sees a rank you cannot find",
    text: "Check the queue name and map on both screens. A player can have a Premier rating, a Competitive rank on Mirage and no visible rank on another map at the same time. When recording progress, keep one row per mode and map, with the date and the displayed value. Converting a Premier number into a medal hides that distinction.",
    href: "/guides/cs2-premier-mode-and-cs-rating-explained", label: "Read a Premier rating separately",
  },
  "/commands/bot-mimic": {
    title: "Troubleshoot a bot that mirrors the wrong player",
    text: "Start a private practice server with one human and one bot. Enable practice cheats and try bot_mimic 1. Test a single crouch before attempting a route. The number refers to a player slot, so a second human joining can make your assumption about the correct slot wrong. Enter bot_mimic 0 when finished and check that the bot stops copying you.",
    href: "/commands/sv-cheats", label: "Check private practice permissions",
  },
  "/cm-360-calculator": {
    title: "Verify the result with a half turn",
    text: "If the result is 52 cm per turn but your mouse pad is 40 cm wide, mark a 26 cm distance. Face a landmark in practice, move horizontally between the marks, lift the mouse back to the start, then repeat. You should face the landmark again. If each pass falls short, check the active DPI profile, sensitivity and yaw before changing the calculation.",
    href: "/edpi-calculator", label: "Check the DPI and sensitivity product",
  },
  "/guides/cs2-launch-options-that-still-work": {
    title: "Find the launch option responsible for a regression",
    text: "Copy your launch line to a text file. Start with a blank line and repeat the same loading or display test. If the issue disappears, restore half the options at a time, keeping each flag with its value. Once you suspect a flag, test it alone and then remove it from the original line. A failure only in combination points to an interaction.",
    href: "/guides/cs2-video-settings-explained", label: "Verify the active video mode in CS2",
  },
  "/guides/cs2-stretched-resolution-guide": {
    title: "Calculate how much wider a model will look",
    text: "A 1280 × 960 image stretched to 1920 × 1080 scales horizontally by 1.5 and vertically by 1.125. Divide those factors and you get 1.33. A circle looks roughly one third wider relative to its height. With aspect-preserving scaling the factors are equal and bars fill the unused area. Neither setting changes the server hitbox.",
    href: "/cm-360-calculator", label: "Verify physical mouse travel independently",
  },
  "/steam-game-ban-checker": {
    title: "Compare two checks without misdating a ban",
    text: "Imagine a profile had one game ban on Monday and two on Friday. The record changed between checks, but the increase does not identify a particular match, title or reporting player. Save both check times and the SteamID64. A matching display name alone is too weak to establish that both checks were for the same account.",
    href: "/guides/vac-ban-vs-game-ban", label: "Read the limits of public ban data",
  },
  "/commands/player-ping": {
    title: "Diagnose a missing middle-click ping",
    text: "Run bind mouse3 to check what the game receives. Save the assignment before changing it. If the mouse software maps the wheel click to a keyboard key, test that key separately in a private lobby. Restore bind mouse3 player_ping only if you want the wheel click to replace its current action. Test against a wall before relying on it in a match.",
    href: "/commands/bind", label: "Look up another key assignment",
  },
};
