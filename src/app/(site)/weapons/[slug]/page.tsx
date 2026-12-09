import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  ARMOUR_LABEL, CATEGORY_LABEL, CATEGORY_PLURAL, HITGROUPS, WEAPONS, WEAPONS_UPDATED, WEAPON_SOURCE, getWeapon, hitDamage, hitsToKill, isShotgun,
  minTimeToKillMs, oneShotRange, rpm, sameCategory, sideLabel, silencerLabel, tableDistances, weaponNote, weaponSeo, type Armour, type Weapon,
} from "@/content/weapons";
import { articleLd, breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { ToolCard } from "@/components/ToolCard";
import { getTool } from "@/tools/registry";
import DamageCalculator from "@/components/weapons/DamageCalculator";

export const dynamicParams = false;

export function generateStaticParams() {
  return WEAPONS.map((w) => ({ slug: w.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const w = getWeapon((await params).slug);
  if (!w) return {};
  const seo = weaponSeo(w);
  return pageMeta({ title: seo.title, description: seo.description, path: seo.path, type: "article", modifiedTime: WEAPONS_UPDATED });
}

const RELATED = ["cs2-wall-penetration-reference", "cs2-spray-pattern-trainer", "cs2-recoil-control-trainer", "cs2-buy-round-planner", "cs2-aim-trainer", "cs2-buy-binds-generator"];
const ARMOURS: Armour[] = ["none", "kevlar", "helmet"];
const money = (n: number | null) => (n == null ? "—" : `$${n.toLocaleString("en-US")}`);
const secs = (n: number) => `${n.toFixed(2).replace(/0$/, "")} s`;

function weaponFaq(w: Weapon) {
  const head = hitDamage(w, "head", "helmet");
  const chest = hitDamage(w, "chest", "kevlar");
  const shotgun = isShotgun(w);
  const faq: { q: string; a: string }[] = [
    { q: `How much does the ${w.name} cost in CS2?`, a: `${money(w.price)} in the buy menu, and a kill with it pays ${money(w.killAward)} in competitive modes. ${sideLabel(w) === "Both teams" ? "Both teams can buy it." : `It can be bought by ${sideLabel(w).replace(" only", "")} only.`}` },
    { q: `How much damage does the ${w.name} do?`, a: shotgun
      ? `Each pellet does ${w.damage} base damage and one shot fires ${w.bullets} pellets. Against Kevlar a chest pellet does ${chest} at point-blank range; damage drops with distance (range modifier ${w.rangeModifier} per 500 units).`
      : `${w.damage} base damage per bullet. At point-blank range that is ${hitDamage(w, "head", "none")} to an unprotected head, ${head} to a head with a helmet and ${chest} to a chest with Kevlar. Damage falls off by a factor of ${w.rangeModifier} every 500 units.` },
  ];
  if (!shotgun && w.type !== "taser") {
    const r = oneShotRange(w, "head", "helmet");
    faq.push({ q: `Can the ${w.name} kill with one headshot through a helmet?`, a: r == null
      ? `No. One headshot does at most ${head} damage to a helmeted player, so it takes ${hitsToKill(w, "head", "helmet")} headshots at point-blank range.`
      : r >= w.range ? `Yes, at every distance up to its maximum range of ${w.range} units: a helmeted headshot does ${head} damage at point-blank range.` : `Yes, up to about ${r.toLocaleString("en-US")} units. Beyond that, damage falloff takes a helmeted headshot under 100.` });
  }
  faq.push({ q: `What is the ${w.name}'s fire rate and magazine size?`, a: `${w.clipSize} rounds per magazine and ${rpm(w)} rounds per minute (${w.cycleTime} s between shots)${w.fullAuto ? ", fully automatic" : ", one shot per click"}${w.burstMode ? ", with a burst mode on secondary fire" : ""}.${w.reloadTime != null ? ` A reload takes ${secs(w.reloadTime)} before you can fire again.` : ""}` });
  faq.push({ q: `How fast can you move with the ${w.name}?`, a: `${w.maxSpeed} units per second with it in your hands${w.maxSpeedAlt != null ? ` and ${w.maxSpeedAlt} in its ${w.zoomLevels > 0 ? "zoomed" : "alternate"} mode` : ""}, compared with 250 for the knife.` });
  return faq;
}

export default async function WeaponPage({ params }: { params: Promise<{ slug: string }> }) {
  const w = getWeapon((await params).slug);
  if (!w) notFound();
  const seo = weaponSeo(w);
  const shotgun = isShotgun(w);
  const note = weaponNote(w);
  const dists = tableDistances(w);
  const peers = sameCategory(w);
  const faq = weaponFaq(w);
  const related = RELATED.map((s) => getTool(s)).filter((t): t is NonNullable<typeof t> => !!t && t.status === "live");
  const tapHelmet = !shotgun && w.type !== "taser" ? oneShotRange(w, "head", "helmet") : null;
  const tapBare = !shotgun && w.type !== "taser" ? oneShotRange(w, "head", "none") : null;
  const silencer = silencerLabel(w);
  const stats: [string, string, string?][] = [
    ["Price", money(w.price)],
    ["Kill reward", money(w.killAward), "competitive"],
    ["Team", sideLabel(w)],
    ["Base damage", shotgun ? `${w.damage} × ${w.bullets} pellets` : String(w.damage)],
    ["Armour penetration", `${Math.round(w.armorPenetration * 1000) / 10}%`, `armour ratio ${w.armorRatio}`],
    ["Headshot multiplier", `× ${w.headshotMultiplier}`],
    ["Fire rate", `${rpm(w)} RPM`, `${w.cycleTime} s per shot${w.fullAuto ? ", automatic" : ""}`],
    ["Magazine", `${w.clipSize}`, w.burstMode ? "burst mode available" : undefined],
    ["Reload", w.reloadTime != null ? secs(w.reloadTime) : shotgun ? "Shell by shell" : "—", w.reloadTime != null ? "until it can fire" : undefined],
    ["Draw time", secs(w.deployTime)],
    ["Movement speed", `${w.maxSpeed} u/s`, w.maxSpeedAlt != null ? `${w.maxSpeedAlt} u/s ${w.zoomLevels > 0 ? "zoomed" : "alternate mode"}` : undefined],
    ["Range modifier", String(w.rangeModifier), "per 500 units"],
    ["Penetration power", String(w.penetration), "through walls"],
    ["Maximum range", `${w.range.toLocaleString("en-US")} units`],
  ];
  if (silencer) stats.push(["Suppressor", silencer]);
  if (w.zoomLevels > 0) stats.push(["Scope", `${w.zoomLevels} zoom level${w.zoomLevels > 1 ? "s" : ""}`]);

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Weapons", href: "/weapons" }, { name: w.name }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Weapon reference · {CATEGORY_LABEL[w.type]}</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">{w.name} stats</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">
          The {w.name} costs {money(w.price)}, does {shotgun ? `${w.damage} damage per pellet with ${w.bullets} pellets per shot` : `${w.damage} base damage per bullet`}, fires at {rpm(w)} rounds per minute from a {w.clipSize}-round magazine and pierces {Math.round(w.armorPenetration * 100)}% of its damage through armour. {note}
        </p>
        <p className="mt-3 text-sm text-mute">Values read from CS2 build {WEAPON_SOURCE.build} ({WEAPON_SOURCE.buildDate}) game files. Damage tables are calculated by CS2Police from those values.</p>
      </header>

      <section aria-labelledby="stats-h" className="mt-8">
        <h2 id="stats-h" className="text-2xl font-bold">{w.name} at a glance</h2>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {stats.map(([k, v, sub]) => (
            <div key={k} className="panel p-3">
              <dt className="text-xs text-dim">{k}</dt>
              <dd className="mono mt-1 text-lg font-semibold text-silver">{v}</dd>
              {sub && <dd className="text-xs text-mute">{sub}</dd>}
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0">
          <section aria-labelledby="dmg-h">
            <h2 id="dmg-h" className="text-2xl font-bold">{w.name} damage by hitbox</h2>
            <p className="mt-2 text-mute">Health damage per {shotgun ? "pellet" : "bullet"} at point-blank range. Kevlar protects the chest, stomach and arms; the helmet protects the head; nothing protects the legs.</p>
            <div className="table-wrap mt-3">
              <table className="table">
                <caption className="sr-only">{w.name} damage per hitbox and armour at 0 units</caption>
                <thead><tr><th scope="col">Hitbox</th>{ARMOURS.map((a) => <th key={a} scope="col">{ARMOUR_LABEL[a]}</th>)}</tr></thead>
                <tbody>
                  {HITGROUPS.map((g) => (
                    <tr key={g.key}><td>{g.label} <span className="text-xs text-dim">× {g.mult(w)}</span></td>{ARMOURS.map((a) => <td key={a} className="mono">{hitDamage(w, g.key, a)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(tapHelmet != null || tapBare != null) && (
              <p className="mt-3 text-[#cdd8ea]">
                <strong className="text-silver">One-tap range:</strong>{" "}
                {tapHelmet != null ? `a headshot kills a helmeted, full-health player up to ${tapHelmet >= w.range ? "its maximum range" : `about ${tapHelmet.toLocaleString("en-US")} units`}` : "a headshot does not kill a helmeted, full-health player in one hit"}
                {tapBare != null ? `, and a player without a helmet up to ${tapBare >= w.range ? "its maximum range" : `about ${tapBare.toLocaleString("en-US")} units`}.` : "."}
              </p>
            )}
          </section>

          <section aria-labelledby="kill-h" className="mt-10">
            <h2 id="kill-h" className="text-2xl font-bold">{shotgun ? "Pellets" : "Shots"} to kill by distance</h2>
            <p className="mt-2 text-mute">{shotgun ? "Pellets" : "Hits"} needed to kill a full-health (100 HP) player with Kevlar and helmet{shotgun ? "" : ", and the fastest possible kill time if every shot lands"}. Distances are in game units; for scale, a player model is about 72 units tall.</p>
            <div className="table-wrap mt-3">
              <table className="table">
                <caption className="sr-only">{w.name} hits to kill against Kevlar and helmet by distance</caption>
                <thead><tr><th scope="col">Distance</th>{HITGROUPS.map((g) => <th key={g.key} scope="col">{g.label}</th>)}</tr></thead>
                <tbody>
                  {dists.map((d) => (
                    <tr key={d}>
                      <td className="mono">{d.toLocaleString("en-US")} u</td>
                      {HITGROUPS.map((g) => {
                        const n = hitsToKill(w, g.key, "helmet", d);
                        return <td key={g.key} className="mono">{n ?? "—"}{!shotgun && n && n > 1 ? <span className="block text-xs text-dim">{minTimeToKillMs(w, n)} ms</span> : null}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="calc-h" className="mt-10">
            <h2 id="calc-h" className="text-2xl font-bold">{w.name} damage calculator</h2>
            <p className="mt-2 text-mute">Pick a distance, armour and target health to see the damage per hitbox and how many {shotgun ? "pellets" : "shots"} you need.</p>
            <div className="panel mt-4 p-4 md:p-5"><DamageCalculator w={w} /></div>
          </section>

          <section aria-labelledby="peers-h" className="mt-10">
            <h2 id="peers-h" className="text-2xl font-bold">{w.name} compared with other {CATEGORY_PLURAL[w.type].toLowerCase()}</h2>
            {peers.length > 1 ? (
              <div className="table-wrap mt-3">
                <table className="table">
                  <caption className="sr-only">{CATEGORY_PLURAL[w.type]} compared</caption>
                  <thead><tr><th scope="col">Weapon</th><th scope="col">Price</th><th scope="col">Damage</th><th scope="col">Armour pen.</th><th scope="col">RPM</th><th scope="col">Magazine</th><th scope="col">Speed</th></tr></thead>
                  <tbody>
                    {peers.map((p) => (
                      <tr key={p.slug} aria-current={p.slug === w.slug ? "true" : undefined} className={p.slug === w.slug ? "bg-[rgba(66,141,255,.08)]" : undefined}>
                        <td>{p.slug === w.slug ? <strong className="text-silver">{p.name}</strong> : <Link href={`/weapons/${p.slug}`} className="text-blue-2 underline underline-offset-2">{p.name}</Link>}<span className="block text-xs text-dim">{sideLabel(p)}</span></td>
                        <td className="mono">{money(p.price)}</td>
                        <td className="mono">{p.damage}{p.bullets > 1 ? ` × ${p.bullets}` : ""}</td>
                        <td className="mono">{Math.round(p.armorPenetration * 100)}%</td>
                        <td className="mono">{rpm(p)}</td>
                        <td className="mono">{p.clipSize}</td>
                        <td className="mono">{p.maxSpeed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-2 text-mute">The {w.name} is the only weapon in its class. See the <Link href="/weapons" className="underline">full weapon table</Link> to compare it with everything else.</p>}
          </section>

          <div className="prose-cs mt-10">
            <section>
              <h2>How these numbers are calculated</h2>
              <p>Base damage, armour ratio, range modifier, fire rate, magazine, reload, movement speed and price are read directly from CS2&apos;s <code>scripts/weapons.vdata</code>; the team that can buy the weapon comes from <code>items_game.txt</code>. Damage at a distance is base damage × range modifier<sup>distance / 500</sup>. A hitbox multiplies that by ×{w.headshotMultiplier} for the head, ×1.25 for the stomach, ×0.75 for the legs and ×1 for the chest and arms. If armour covers the hitbox, the health damage is multiplied by the armour penetration ({Math.round(w.armorPenetration * 1000) / 10}%, which is half the armour ratio).</p>
              <p>The hitbox multipliers are engine values, not stored per weapon in the game files, so we cite the community&apos;s documentation of them. Walls reduce damage further; the <Link href="/cs2-wall-penetration-reference">wall penetration reference</Link> compares penetration power across weapons. Practise the spray with the <Link href="/cs2-spray-pattern-trainer">spray pattern trainer</Link> (illustrative patterns, not the exact in-game spray).</p>
            </section>
            <section>
              <h2>Frequently asked questions</h2>
              <div className="not-prose">
                {faq.map((f) => (
                  <details key={f.q} className="faq">
                    <summary>{f.q}</summary>
                    <div className="faq-a">{f.a}</div>
                  </details>
                ))}
              </div>
            </section>
          </div>
        </article>

        <aside className="space-y-6">
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">Data source</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-dim">Game build</dt><dd className="mono text-silver">{WEAPON_SOURCE.build} ({WEAPON_SOURCE.buildDate})</dd></div>
              <div><dt className="text-dim">Checked</dt><dd className="mono text-silver"><time dateTime={WEAPONS_UPDATED}>{WEAPONS_UPDATED}</time></dd></div>
              <div><dt className="text-dim">Internal name</dt><dd className="mono text-mute">{w.id} · item {w.defIndex}</dd></div>
              <div>
                <dt className="text-dim">Sources</dt>
                <dd>
                  <ul className="mt-1 space-y-1">
                    <li><a href={WEAPON_SOURCE.vdataUrl} rel="noopener nofollow" target="_blank" className="break-words text-blue-2 underline underline-offset-2">weapons.vdata (SteamDatabase GameTracking-CS2 mirror)</a></li>
                    <li><a href={WEAPON_SOURCE.itemsUrl} rel="noopener nofollow" target="_blank" className="break-words text-blue-2 underline underline-offset-2">items_game.txt (same commit)</a></li>
                    <li><a href={WEAPON_SOURCE.hitgroupUrl} rel="noopener nofollow" target="_blank" className="break-words text-blue-2 underline underline-offset-2">Counter-Strike Wiki: armour and damage system (hitbox multipliers)</a></li>
                  </ul>
                </dd>
              </div>
            </dl>
          </div>
          <nav aria-labelledby="other-w-h" className="panel p-5">
            <h2 id="other-w-h" className="display text-base font-semibold">Other weapons</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {WEAPONS.filter((x) => x.slug !== w.slug && x.type === w.type).slice(0, 12).map((o) => <li key={o.slug}><Link href={`/weapons/${o.slug}`} className="btn btn-ghost btn-sm">{o.name}</Link></li>)}
            </ul>
            <p className="mt-3 text-sm"><Link href="/weapons" className="inline-flex min-h-[32px] items-center text-blue-2 underline underline-offset-2">All CS2 weapon stats</Link></p>
          </nav>
          <Notice>Numbers are game-file values and calculations, not in-game measurements. CS2Police is independent and not affiliated with Valve.</Notice>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="mt-14" aria-labelledby="related-h">
          <h2 id="related-h" className="text-2xl font-bold">Related tools</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <ToolCard key={r.slug} t={r} />)}</div>
        </section>
      )}

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Weapons", path: "/weapons" }, { name: w.name, path: seo.path }])} />
      <JsonLd data={articleLd({ title: seo.title, description: seo.description, path: seo.path, published: WEAPONS_UPDATED, modified: WEAPONS_UPDATED })} />
      <JsonLd data={faqLd(faq)} />
    </div>
  );
}
