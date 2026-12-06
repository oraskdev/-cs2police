/**
 * CS2 competitive economy constants.
 *
 * Every number here was read on VERIFIED_ON from the game's own shipped files
 * (mirrored by SteamDatabase/GameTracking-CS2), the default convar dump, or Valve's release notes.
 * Nothing is taken from memory or third-party guides.
 */
export const ECONOMY_VERIFIED_ON = "2026-12-06";

export const ECONOMY_SOURCES = {
  cfg: { label: "gamemode_competitive.cfg shipped with CS2 (SteamDatabase/GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/cfg/gamemode_competitive.cfg" },
  vdata: { label: "weapons.vdata shipped with CS2: m_nPrice and m_nKillAward (SteamDatabase/GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata" },
  notes: { label: "Counter-Strike 2 release notes (Valve)", url: "https://www.counter-strike.net/news/updates" },
  convars: { label: "CS2 convar dump with default values (cs2.poggu.me)", url: "https://cs2.poggu.me/dumped-data/convar-list/" },
} as const;

export const ECON = {
  /** mp_startmoney */
  startMoney: 800,
  /** mp_maxmoney */
  maxMoney: 16000,
  /** mp_maxrounds: 24 rounds of regulation, 12 per half, first to 13. */
  maxRounds: 24,
  roundsPerHalf: 12,
  roundsToWin: 13,
  /** cash_team_loser_bonus */
  loserBonusBase: 1400,
  /** cash_team_loser_bonus_consecutive_rounds */
  loserBonusStep: 500,
  /** Highest loss-bonus level: 1400 + 4 x 500 = 3400. */
  maxLossLevel: 4,
  /** mp_starting_losses: each half starts one step up the ladder, so a lost pistol round pays $1,900. */
  startingLossLevel: 1,
  /** cash_team_elimination_bomb_map */
  winElimination: 3250,
  /** cash_team_terrorist_win_bomb */
  winBombExploded: 3500,
  /** cash_team_win_by_defusing_bomb */
  winBombDefused: 3500,
  /** cash_team_win_by_time_running_out_bomb */
  winTimeExpired: 3250,
  /** cash_team_planted_bomb_but_defused (reduced from $800 in the 23 May 2024 update). */
  plantedButDefused: 600,
  /** cash_player_bomb_planted / cash_player_bomb_defused: personal award to the one player who did it. */
  playerPlant: 300,
  playerDefuse: 300,
  /** Release notes 16 Jul 2025: CTs receive a $50 team award for each Terrorist eliminated in a round. */
  ctTeamAwardPerKill: 50,
  /** cash_player_killed_enemy_default (multiplied per weapon by m_nKillAward / 300). */
  killDefault: 300,
} as const;

export type KillRewardRow = { group: string; weapons: string; reward: number; note?: string };

/** Competitive kill rewards, read from m_nKillAward in weapons.vdata. */
export const KILL_REWARDS: KillRewardRow[] = [
  { group: "Knife", weapons: "Any knife", reward: 1500 },
  { group: "Shotguns", weapons: "Nova, Sawed-Off, MAG-7", reward: 900 },
  { group: "Shotguns", weapons: "XM1014", reward: 600, note: "Reduced from $900 on 25 Apr 2024" },
  { group: "SMGs", weapons: "MAC-10, MP9, MP7, MP5-SD, UMP-45, PP-Bizon", reward: 600 },
  { group: "SMGs", weapons: "P90", reward: 300 },
  { group: "Pistols", weapons: "All pistols, including the CZ75-Auto", reward: 300, note: "CZ75-Auto raised from $100 on 25 Apr 2024" },
  { group: "Rifles", weapons: "Galil AR, FAMAS, AK-47, M4A4, M4A1-S, SG 553, AUG", reward: 300 },
  { group: "Sniper rifles", weapons: "SSG 08, SCAR-20, G3SG1", reward: 300 },
  { group: "Sniper rifles", weapons: "AWP", reward: 100 },
  { group: "Machine guns", weapons: "M249, Negev", reward: 300 },
  { group: "Grenades", weapons: "HE, Molotov, Incendiary and other grenade kills", reward: 300 },
  { group: "Zeus x27", weapons: "Zeus x27", reward: 100, note: "Raised from $0 on 25 Apr 2024" },
];
