/**
 * Versions of the vendored research datasets, kept as small constants so tool metadata can cite them without importing
 * the data itself. tests/unit/research/datasets.test.ts fails if these drift from the files in ./data.
 */
export const BYMYKEL = { commit: "2e0a0ccb7f92aeb227d618b6648e983b6defc4cd", fetchedAt: "2026-12-09", stickers: 11907, dopplerEntries: 181, dopplerWeapons: 19, skins: 1974 } as const;
export const GAMETRACKING = { commit: "02649c8c6f7520efc20baa3c4fb4588cf8668e60", build: "1.42.0.1", buildDate: "Dec 07 2026", fetchedAt: "2026-12-09", weapons: 35 } as const;
export const CSFLOAT_EXTENSION = { commit: "9d7a5035bf3c4a2c6e23cc7964d5624c48888875" } as const;

export const SRC = {
  bymykelRepo: "https://github.com/ByMykel/CSGO-API",
  bymykelLicense: "https://github.com/ByMykel/CSGO-API/blob/main/LICENSE",
  bymykelStickers: `https://github.com/ByMykel/CSGO-API/blob/${BYMYKEL.commit}/public/api/en/stickers.json`,
  bymykelSkins: `https://github.com/ByMykel/CSGO-API/blob/${BYMYKEL.commit}/public/api/en/skins.json`,
  itemsGame: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/items/items_game.txt",
  weaponsVdata: `https://github.com/SteamDatabase/GameTracking-CS2/blob/${GAMETRACKING.commit}/game/csgo/pak01_dir/scripts/weapons.vdata`,
  gameTracking: "https://github.com/SteamDatabase/GameTracking-CS2",
  kizilovvDoppler: "https://github.com/kizilovv/cs2-pattern-data/blob/main/data/doppler-phases.json",
} as const;
