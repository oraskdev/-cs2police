import { preflight, v1 } from "@/lib/api-v1/core";
import { commandsEndpoint } from "@/lib/api-v1/endpoints";

/** GET /api/v1/commands?q=&limit=&category=: console command search. Bearer key required; never reads the session cookie. */
export const GET = v1(commandsEndpoint);
export const OPTIONS = preflight;
