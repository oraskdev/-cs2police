import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { adminPage } from "@/lib/admin";
import { fmtBytes } from "@/lib/admin/ops";
import { Card, Empty, PageHead } from "@/components/admin/ui";
import { ContentNav } from "@/components/admin/content/ContentNav";

export const metadata = { title: "Media" };

async function brandAssets(): Promise<{ name: string; bytes: number }[] | null> {
  try {
    const dir = path.join(process.cwd(), "public", "brand");
    const names = (await readdir(dir)).filter((n) => /^[\w.-]+\.(svg|png|webp|jpg|jpeg|ico)$/i.test(n)).sort();
    return await Promise.all(names.map(async (name) => ({ name, bytes: (await stat(path.join(dir, name))).size })));
  } catch { return null; }
}

export default async function MediaPage() {
  await adminPage("content.read");
  const assets = await brandAssets();
  return (
    <>
      <PageHead title="Media library" lead="Built-in brand assets. Uploads are intentionally switched off." />
      <ContentNav current="/admin/content/media" />
      <div className="grid gap-4">
        <Card title="Upload">
          <fieldset disabled aria-describedby="upload-reason" className="opacity-70">
            <legend className="sr-only">Upload media (disabled)</legend>
            <label className="label" htmlFor="media-file">File</label>
            <input id="media-file" type="file" className="input" disabled />
            <button type="button" className="btn btn-primary mt-3" disabled>Upload</button>
          </fieldset>
          <p id="upload-reason" className="mt-3 text-sm text-mute"><span className="badge badge-warn mr-2">Disabled</span>Uploads are intentionally disabled: there is no malware scanning for uploaded files yet. Articles are text-only (Markdown) and use the generated social preview image.</p>
        </Card>
        <Card title="Built-in brand assets (/brand)">
          {assets === null ? <Empty>Unavailable — the /public/brand directory could not be read in this deployment.</Empty> : assets.length === 0 ? <Empty>No brand assets found in /public/brand.</Empty> : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {assets.map((a) => (
                <li key={a.name} className="rounded-xl border border-line p-3">
                  <div className="flex h-28 items-center justify-center rounded-lg bg-ink">
                    {/* Our own original asset served from our own origin. */}
                    <img src={`/brand/${a.name}`} alt={`Brand asset ${a.name}`} className="max-h-24 max-w-full" loading="lazy" />
                  </div>
                  <p className="mono mt-2 break-all text-sm">/brand/{a.name}</p>
                  <p className="text-xs text-dim">{fmtBytes(a.bytes)}</p>
                  <a className="btn btn-ghost btn-sm mt-2" href={`/brand/${a.name}`} target="_blank" rel="noopener">Open</a>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-dim">Original CS2Police artwork only. Brand assets are changed through a code deployment, not from the admin.</p>
        </Card>
      </div>
    </>
  );
}
