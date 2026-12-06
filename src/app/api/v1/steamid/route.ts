import { preflight, v1 } from "@/lib/api-v1/core";
import { steamIdEndpoint } from "@/lib/api-v1/endpoints";

/** GET /api/v1/steamid?input=…: pure SteamID format conversion, no Steam request. Bearer key required; never reads the session cookie. */
export const GET = v1(steamIdEndpoint);
export const OPTIONS = preflight;
