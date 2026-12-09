import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/guard";
import { getDemo } from "@/lib/demo/service";
import { HttpError } from "@/lib/session";
import { DemoResultView, type DemoView } from "./DemoResultView";

export const metadata: Metadata = { title: "Demo analysis result", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await pageUser(`/match-review/demos/${encodeURIComponent(id)}`);
  let demo: DemoView;
  try { demo = (await getDemo(user.id, id)) as DemoView; }
  catch (e) { if (e instanceof HttpError && e.status === 404) notFound(); throw e; }
  return (
    <div className="container-x pb-10 pt-6 md:pt-10">
      <p className="eyebrow">Your account · private</p>
      <p className="mt-1 text-sm"><Link href="/match-review/demos" className="text-blue-2 underline">← All demo analyses</Link></p>
      <DemoResultView initial={demo} />
    </div>
  );
}
