import { preflight, v1 } from "@/lib/api-v1/core";
import { sensitivityConvertEndpoint } from "@/lib/api-v1/endpoints";

/** GET /api/v1/sensitivity/convert?from=&to=&sens=&dpi=: sensitivity conversion between games. Bearer key required; never reads the session cookie. */
export const GET = v1(sensitivityConvertEndpoint);
export const OPTIONS = preflight;
