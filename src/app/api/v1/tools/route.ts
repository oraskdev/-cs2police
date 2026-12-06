import { preflight, v1 } from "@/lib/api-v1/core";
import { toolsEndpoint } from "@/lib/api-v1/endpoints";

/** GET /api/v1/tools: live tools with their page and embed addresses. Bearer key required; never reads the session cookie. */
export const GET = v1(toolsEndpoint);
export const OPTIONS = preflight;
