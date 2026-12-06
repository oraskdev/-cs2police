import { preflight, v1 } from "@/lib/api-v1/core";
import { commandEndpoint } from "@/lib/api-v1/endpoints";

/** GET /api/v1/commands/{name}: one console command by name or slug. Bearer key required; never reads the session cookie. */
export const GET = v1<{ name: string }>(commandEndpoint);
export const OPTIONS = preflight;
