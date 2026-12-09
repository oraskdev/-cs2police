import Link from "next/link";
import { CATEGORY_ORDER, CATEGORY_PLURAL, WEAPONS, WEAPONS_UPDATED, WEAPON_SOURCE, hitDamage, isShotgun, oneShotRange, rpm, sideLabel } from "@/content/weapons";
import { abs, breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";

const PATH = "/weapons";
export const metadata = pageMeta({
  title: "CS2 Weapon Stats: Damage, Fire Rate & Prices for Every Gun",
  description: `Stats for all ${WEAPONS.length} CS2 guns from the game files: price, damage, armour penetration, fire rate, magazine, reload and movement speed, plus kill tables.`,
  path: PATH,
});

const money = (n: number | null) => (n == null ? "—" : `$${n.toLocaleString("en-US")}`);

const helmetOneTaps = WEAPONS.filter((w) => !isShotgun(w) && w.type !== "taser" && oneShotRange(w, "head", "helmet") != null);
const fastest = [...WEAPONS].filter((w) => w.type !== "taser").sort((a, b) => a.cycleTime - b.cycleTime)[0];

const FAQ = [
  { q: "Where do these CS2 weapon stats come from?", a: `From the game's own scripts/weapons.vdata and items_game.txt for build ${WEAPON_SOURCE.build} (${WEAPON_SOURCE.buildDate}), as mirrored by the SteamDatabase GameTracking-CS2 project. We publish the numbers, not the files, and recheck them when the game updates.` },
  { q: "Which CS2 guns kill with one headshot through a helmet?", a: `At point-blank range: ${helmetOneTaps.map((w) => w.name).join(", ")}. Each weapon page shows how far that one-tap range reaches before damage falloff takes it below 100.` },
  { q: "Which CS2 gun fires fastest?", a: `The ${fastest.name}, with ${rpm(fastest)} rounds per minute (${fastest.cycleTime} s between shots), going by the cycle time in the game files.` },
  { q: "Are the time-to-kill numbers real?", a: "They are the theoretical minimum if every shot lands: shots needed minus one, times the time between shots. Real fights are slower because of spread, recoil and movement." },
];

export default function WeaponsIndex() {
  const groups = CATEGORY_ORDER.map((c) => ({ c, items: WEAPONS.filter((w) => w.type === c) })).filter((g) => g.items.length);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Weapons" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Weapon reference · from the game files</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">CS2 weapon stats</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">
          Price, damage, armour penetration, fire rate, magazine and movement speed for all {WEAPONS.length} guns in Counter-Strike 2, read from the game&apos;s own files for build {WEAPON_SOURCE.build}. Open a weapon for damage by hitbox, shots to kill at different distances and an interactive damage calculator.
        </p>
      </header>

      {groups.map((g) => (
        <section key={g.c} aria-labelledby={`h-${g.c}`} className="mt-10">
          <h2 id={`h-${g.c}`} className="text-2xl font-bold">{CATEGORY_PLURAL[g.c]} <span className="mono text-base font-normal text-dim">({g.items.length})</span></h2>
          <div className="table-wrap mt-3">
            <table className="table">
              <caption className="sr-only">CS2 {CATEGORY_PLURAL[g.c].toLowerCase()} stats</caption>
              <thead><tr><th scope="col">Weapon</th><th scope="col">Price</th><th scope="col">Damage</th><th scope="col">Head (helmet)</th><th scope="col">Armour pen.</th><th scope="col">RPM</th><th scope="col">Magazine</th><th scope="col">Speed</th></tr></thead>
              <tbody>
                {g.items.map((w) => (
                  <tr key={w.slug}>
                    <td><Link href={`/weapons/${w.slug}`} className="font-semibold text-blue-2 underline underline-offset-2">{w.name}</Link><span className="block text-xs text-dim">{sideLabel(w)}</span></td>
                    <td className="mono">{money(w.price)}</td>
                    <td className="mono">{w.damage}{w.bullets > 1 ? ` × ${w.bullets}` : ""}</td>
                    <td className="mono">{hitDamage(w, "head", "helmet")}{w.bullets > 1 ? " / pellet" : ""}</td>
                    <td className="mono">{Math.round(w.armorPenetration * 100)}%</td>
                    <td className="mono">{rpm(w)}</td>
                    <td className="mono">{w.clipSize}</td>
                    <td className="mono">{w.maxSpeed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="prose-cs min-w-0">
          <h2 className="!mt-0">Reading the table</h2>
          <p><strong>Damage</strong> is the base damage of one bullet (one pellet for shotguns) before distance, hitbox and armour. <strong>Head (helmet)</strong> is what one point-blank headshot does to a player wearing a helmet. <strong>Armour penetration</strong> is the share of damage that still reaches health when armour covers the hitbox. <strong>RPM</strong> is rounds per minute from the weapon&apos;s cycle time and <strong>speed</strong> is the running speed in units per second with the weapon out (the knife is 250).</p>
          <p>For walls, compare penetration power in the <Link href="/cs2-wall-penetration-reference">wall penetration reference</Link>; for buy decisions, the <Link href="/cs2-buy-round-planner">buy round planner</Link> uses the same prices.</p>
          <h2>Frequently asked questions</h2>
          {FAQ.map((f) => <div key={f.q}><h3>{f.q}</h3><p>{f.a}</p></div>)}
        </article>
        <aside className="space-y-6">
          <div className="panel p-5 text-sm">
            <h2 className="display text-base font-semibold">Data source</h2>
            <p className="mt-2 text-mute">CS2 build <span className="mono text-silver">{WEAPON_SOURCE.build}</span> ({WEAPON_SOURCE.buildDate}), checked <time dateTime={WEAPONS_UPDATED} className="mono text-silver">{WEAPONS_UPDATED}</time>. <a href={WEAPON_SOURCE.vdataUrl} rel="noopener nofollow" target="_blank" className="text-blue-2 underline underline-offset-2">weapons.vdata</a> and <a href={WEAPON_SOURCE.itemsUrl} rel="noopener nofollow" target="_blank" className="text-blue-2 underline underline-offset-2">items_game.txt</a> via SteamDatabase GameTracking-CS2.</p>
          </div>
          <Notice>Game-file values and our calculations, not in-game measurements. CS2Police is independent and not affiliated with Valve.</Notice>
        </aside>
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Weapons", path: PATH }])} />
      <JsonLd data={faqLd(FAQ)} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "ItemList", name: "CS2 weapons", itemListElement: WEAPONS.map((w, i) => ({ "@type": "ListItem", position: i + 1, name: w.name, url: abs(`/weapons/${w.slug}`) })) }} />
    </div>
  );
}
