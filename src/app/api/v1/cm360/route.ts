import { preflight, v1 } from "@/lib/api-v1/core";
import { cm360Endpoint } from "@/lib/api-v1/endpoints";

/** GET /api/v1/cm360?dpi=&sens=: mouse travel for a full turn. Bearer key required; never reads the session cookie. */
export const GET = v1(cm360Endpoint);
export const OPTIONS = preflight;
