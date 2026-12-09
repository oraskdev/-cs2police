import { json, route } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { acceptUpload, summary } from "@/lib/demo/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Upload one of your own CS2 demos. The request body is the raw file (application/octet-stream), streamed to the
 * server's temp disk with the size limit enforced while reading. Headers: x-file-name (URI-encoded display name),
 * x-file-modified (the file's lastModified in ms, optional).
 *
 * This path is excluded from the proxy matcher (src/proxy.ts): with a proxy, Next.js buffers request bodies in
 * memory and cuts them at 10 MB.
 */
export const POST = route(async (req) => {
  const { user } = await requireUser();
  const row = await acceptUpload(user, req);
  return json({ demo: summary(row) }, 202);
});
