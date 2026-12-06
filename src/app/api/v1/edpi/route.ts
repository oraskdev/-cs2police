import { preflight, v1 } from "@/lib/api-v1/core";
import { edpiEndpoint } from "@/lib/api-v1/endpoints";

/** GET /api/v1/edpi?dpi=&sens=: effective DPI. Bearer key required; never reads the session cookie. */
export const GET = v1(edpiEndpoint);
export const OPTIONS = preflight;
