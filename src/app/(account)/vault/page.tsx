import type { Metadata } from "next";
import Link from "next/link";
import { pageUser } from "@/lib/guard";
import { VERIFIED_BUILD } from "@/content/commands";
import { Vault } from "./Vault";

export const metadata: Metadata = { title: "Cloud Config Vault", robots: { index: false, follow: false } };

export default async function Page() {
  await pageUser("/vault");
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Your account · private</p>
      <h1 className="mt-1 text-2xl font-bold md:text-3xl">Cloud Config Vault</h1>
      <p className="mt-2 max-w-3xl text-mute">Keep your CS2 configs in one place: every save is a new version you can compare or restore, and each config is checked against our verified command reference (CS2 build {VERIFIED_BUILD.patch}). Configs are stored as text and never run on our servers. Nothing is public unless you turn on a share link or publish a config to the <Link className="text-blue-2 underline" href="/configs">community config library</Link>.</p>
      <Vault />
    </div>
  );
}
