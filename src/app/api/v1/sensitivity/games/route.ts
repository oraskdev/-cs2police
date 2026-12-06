import { preflight, v1 } from "@/lib/api-v1/core";
import { sensitivityGamesEndpoint } from "@/lib/api-v1/endpoints";

/** GET /api/v1/sensitivity/games: games supported by the converter. Bearer key required; never reads the session cookie. */
export const GET = v1(sensitivityGamesEndpoint);
export const OPTIONS = preflight;
