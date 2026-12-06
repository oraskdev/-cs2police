import Link from "next/link";
import { pageMeta, breadcrumbLd } from "@/lib/seo";
import { Crumbs, Unavailable } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";

// Not indexed and not in the sitemap until verified entries exist: no empty indexed shells.
export const metadata = pageMeta({ title: "CS2 Pro Settings & Crosshairs (verification in progress)", description: "Our library of professional CS2 settings is not published yet. We only list settings we can verify against a primary source, with the date checked.", path: "/pro-settings", noindex: true });

export default function ProSettings() {
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Pro settings" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Pro settings library</p>
        <h1 className="mt-2 text-3xl font-bold md:text-[2.6rem]">CS2 pro settings and crosshairs</h1>
        <p className="mt-4 text-lg text-[#cdd8ea]">No pro settings are published here yet. A player’s sensitivity, crosshair or resolution is only useful if it is real and current, so each entry will need a primary source (the player’s own config, stream or an official team post) and a “verified on” date before it appears.</p>
      </header>
      <div className="mt-8"><Unavailable title="0 verified entries published">We do not copy settings from other databases or guess them. This page will list entries as soon as they pass verification, and it stays out of search indexes until then.</Unavailable></div>
      <section className="prose-cs mt-10 max-w-3xl">
        <h2>Build your own setup in the meantime</h2>
        <ul>
          <li><Link href="/cs2-crosshair-generator">Crosshair generator</Link> and <Link href="/cs2-crosshair-code-decoder">crosshair code decoder</Link> — decode any share code you find and tweak it.</li>
          <li><Link href="/cs2-sensitivity-converter">Sensitivity converter</Link>, <Link href="/edpi-calculator">eDPI</Link> and <Link href="/cm-360-calculator">cm/360</Link> calculators.</li>
          <li><Link href="/cs2-viewmodel-generator">Viewmodel generator</Link> and <Link href="/cs2-autoexec-generator">autoexec builder</Link>.</li>
        </ul>
      </section>
      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Pro settings", path: "/pro-settings" }])} />
    </div>
  );
}
