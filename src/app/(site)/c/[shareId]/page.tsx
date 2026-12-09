import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sharedConfig, compatibility } from "@/lib/config-vault";
import { CopyText } from "./CopyText";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shared CS2 config", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params;
  const c = await sharedConfig(shareId);
  if (!c) notFound();
  const compat = compatibility(c.text);
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Shared config · read only</p>
      <h1 className="mt-1 break-words text-2xl font-bold md:text-3xl">{c.name}</h1>
      <p className="mt-2 max-w-3xl text-mute">A CS2 config a CS2Police user chose to share (version {c.version}, updated {new Date(c.updatedAt).toISOString().slice(0, 10)}). Review it before using it: copy it into a .cfg file in your CS2 cfg folder and run <span className="mono">exec filename</span> in the console.</p>
      <div className="card mt-6 p-4">
        <div className="mb-2 flex justify-end"><CopyText text={c.text} /></div>
        <pre className="mono max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/30 p-3 text-xs">{c.text}</pre>
      </div>
      <p className="mt-4 text-sm text-mute">Checked against {compat.checkedAgainst} commands verified on CS2 build {compat.build}: {compat.verified.length} recognised{compat.cheats.length ? `, ${compat.cheats.length} need sv_cheats` : ""}{compat.unknown.length ? `, ${compat.unknown.length} not in our reference` : ""}. Keep your own configs in the <Link className="text-blue-2 underline" href="/vault">Cloud Config Vault</Link>.</p>
    </div>
  );
}
