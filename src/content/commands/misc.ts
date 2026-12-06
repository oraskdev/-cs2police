import { define, NOTES, SRC } from "./types";

export const miscCommands = define("misc", [
  {
    name: "con_enable",
    type: "cvar",
    def: "false",
    values: "0 or 1 (false / true)",
    summary: "con_enable 1 allows the developer console to be opened; it is off by default and matches the Enable Developer Console option in the game settings.",
    details: [
      "The console is disabled on a fresh installation. This variable is the switch behind the Enable Developer Console (~) option in Settings, under the Game tab. Set that option to Yes and the console key starts working.",
      "There is an obvious catch to using the variable itself: you cannot type it into a console you cannot open. Its practical uses are in a config file and as a launch option. Adding -console to the game's launch options in Steam also opens the console at startup, which is a handy fallback if the key does not respond.",
      "Once enabled, the console is opened with the key bound to toggleconsole, which is the grave or tilde key by default. On keyboard layouts where that key is hard to reach or does not register, bind toggleconsole to a different key in the keyboard settings.",
    ],
    examples: [
      ["con_enable 1", "Allow the console to be opened (place in a config file)."],
      ["bind f10 toggleconsole", "Open the console with F10 if the default key is awkward on your layout."],
    ],
    related: ["toggleconsole", "find", "help", "exec"],
    src: [SRC.defaultKeys],
  },
  {
    name: "toggleconsole",
    type: "command",
    summary: "toggleconsole opens the developer console if it is closed and closes it if it is open; it is bound to the ` (grave/tilde) key by default.",
    details: [
      "This is the command behind the console key. Valve's default key bindings assign it to the grave accent key, the one below Escape on most keyboards that also carries the tilde. It only does anything when the console has been enabled in the game settings.",
      "If the default key does not work for you, which is common on non-US keyboard layouts where that position holds a different character, bind the command to another key from the keyboard settings or with the bind command. Function keys are a popular choice because they are not used for much else. One restriction is documented in Valve's notes from September 2023: toggleconsole cannot be bound to the left mouse button, because that was preventing normal menu interaction.",
      "The related commands showconsole and hideconsole open or close the console without toggling, which is occasionally useful in scripts.",
    ],
    examples: [
      ["bind ` toggleconsole", "The default console key."],
      ["bind f10 toggleconsole", "Use F10 to open and close the console."],
    ],
    related: ["con_enable", "bind", "find", "help"],
    src: [SRC.defaultKeys, NOTES.consoleKey],
  },
  {
    name: "find",
    type: "command",
    syntax: "find <text>",
    summary: "find searches every console command and variable for the text you give it, looking in both names and descriptions.",
    details: [
      "With thousands of commands in the game, nobody remembers them all. find lists every command and variable whose name or help text contains your search term. Searching for a fragment such as radar or crosshair shows the whole family of related settings in one go, each with its description.",
      "It is also the best way to check whether a command from an old guide still exists in CS2. If find returns nothing for a name, the game does not have it, and you can stop wondering why your config line does nothing. Many CS:GO commands were removed or renamed, so this check saves a lot of time.",
      "Once you have a name, the help command prints the full description of that single item. The console also suggests matching names as you type, which is a quick alternative for short lookups.",
    ],
    examples: [
      ["find radar", "List every command and variable mentioning radar."],
      ["find cl_crosshair", "List the crosshair variables in the current build."],
    ],
    related: ["help", "toggleconsole", "con_enable", "echo"],
  },
  {
    name: "help",
    type: "command",
    syntax: "help <name>",
    summary: "help prints the built-in description of a single console command or variable.",
    details: [
      "Type help followed by a command or variable name and the game prints what it knows about it: the description written by the developers and, for variables, information such as the current value. It is the fastest route to an authoritative answer, because the text comes from the build you are running and not from a guide that may be out of date.",
      "For settings with several modes the description often lists what each value means, as with cl_crosshairstyle or cl_hud_color. Not everything is documented, though; some commands and variables have an empty description, and for those you have to rely on release notes or testing.",
      "Use find when you do not know the exact name and help when you do. Typing just a variable's name with no value is another quick check: the console prints its current setting.",
    ],
    examples: [
      ["help cl_crosshairstyle", "Show the description and style list for the crosshair style variable."],
      ["help fps_max", "Show what the frame rate limiter does."],
    ],
    related: ["find", "toggleconsole", "echo", "con_enable"],
  },
  {
    name: "quit",
    type: "command",
    summary: "quit closes Counter-Strike 2 immediately and returns you to the desktop.",
    details: [
      "The command exits the game without any confirmation dialog. It is the quickest way to close CS2 when you are already in the console, and it works from the main menu and from inside a server alike.",
      "Be careful about when you use it. Leaving a competitive or Premier match in progress counts as abandoning, with the usual cooldown penalties, whichever way you close the game. If you only want to leave a server and stay in the game, use disconnect.",
      "Some players bind quit to a key for convenience; if you do, choose a key that you cannot hit by accident in the middle of a round. Valve's default layout takes the safer approach of binding F10 to a quit prompt that asks for confirmation.",
    ],
    examples: [
      ["quit", "Close the game."],
      ["host_writeconfig; quit", "Save your settings, then close the game."],
    ],
    related: ["disconnect", "host_writeconfig", "connect", "toggleconsole"],
    src: [SRC.defaultKeys],
  },
  {
    name: "disconnect",
    type: "command",
    summary: "disconnect leaves the current server and returns you to the main menu.",
    details: [
      "Use it to drop out of a server, a demo or a local game without closing CS2. You arrive back at the main menu with the game still running, ready to queue or join something else.",
      "It is the normal way to end a private practice session or leave a community server. The same caution applies as with quitting: disconnecting from an official competitive or Premier match while it is still running is treated as leaving the match, and if you do not reconnect in time you will be given an abandon and a cooldown. In those modes, only disconnect once the match has finished.",
      "On a local game that you are hosting, disconnecting also shuts the server down, so any settings you changed with server commands are gone the next time you load a map. Keep them in a config file and reload it with exec.",
    ],
    examples: [
      ["disconnect", "Leave the current server."],
      ["disconnect; map de_dust2", "Leave and immediately start a new local game."],
    ],
    related: ["connect", "quit", "map", "host_writeconfig"],
  },
  {
    name: "connect",
    type: "command",
    syntax: "connect <address[:port]>",
    summary: "connect joins a server by its IP address or hostname, with an optional port.",
    details: [
      "Give the command a server address and the game attempts to join it. The address can be an IP or a hostname, followed by a colon and port number if the server does not use the default. This is how you join a community server, a scrim server or a friend's dedicated server directly, without going through a browser or an invite.",
      "If the server has a password, set it first with the password variable, or the connection will be refused. Many server operators publish a ready-made line that sets the password and connects in one go, which you can paste straight into the console.",
      "Only connect to servers you have reason to trust. Community servers can run their own rules and plugins, and a connect line from an unknown source deserves the same caution as any other link from a stranger. After joining, the status command shows what you are connected to.",
    ],
    examples: [
      ["connect 192.0.2.10:27015", "Join a server by IP address and port."],
      ["password scrim123; connect play.example.com:27015", "Set the server password, then join by hostname."],
    ],
    related: ["disconnect", "quit", "mm_dedicated_search_maxping", "exec"],
  },
]);
