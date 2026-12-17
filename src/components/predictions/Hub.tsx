import { MatchDetail, RecentResults } from "./MatchDetail";
import { MatchSignal } from "./MatchSignal";
import { TeamMark } from "./TeamMark";
import s from "./signal.module.css";
import { EmailLogin } from "./EmailLogin";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { TranslationNotice } from "@/components/i18n/TranslationNotice";
import { LOCALE_INFO, type Locale } from "@/i18n/config";
import { localizedPath } from "@/i18n/pages";
import { predictionText } from "@/i18n/predictions";
import { abs, pageMeta } from "@/lib/seo";
import { localizedMeta, withAlternates } from "@/lib/i18n-seo";
import { getMember } from "@/lib/session";
import { flag } from "@/lib/settings";
import { enabled, canSell, embedUrl, schedule, warm } from "@/lib/predictions/guessfc";
import { FREE, PREMIUM, HUB, passes, passPrice } from "@/lib/predictions/plan";
import { fixtures, results } from "@/lib/predictions/fixtures";
import { personal } from "@/lib/predictions/access";
import { Action } from "./Action";

export function predictionMeta(locale: Locale) {
  const t = predictionText[locale];
  const meta = { path: HUB, title: t.title, description: t.intro };
  return locale === "en" ? withAlternates(pageMeta(meta), HUB) : localizedMeta({ ...meta, locale });
}

type Read = Awaited<ReturnType<typeof results>>[number];

function Pick({ read, locale, panel = false }: { read: Read; locale: Locale; panel?: boolean }) {
  const t = predictionText[locale];
  const src =
    panel && read.perMap !== null && Date.parse(read.beginAt) > Date.now() ? embedUrl(read.matchId) : null;
  const first = Math.round(read.firstTeamWinProbability * 1000) / 10;
  return (
    <div lang={locale} className="mt-3 space-y-3 break-words border-t border-line pt-3">
      <div className="flex justify-between gap-3 text-sm font-bold" dir="ltr">
        <bdi>
          {read.names[0]} · {first}%
        </bdi>
        <bdi>
          {read.names[1]} · {+(100 - first).toFixed(1)}%
        </bdi>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-amber-400" dir="ltr">
        <div
          className={s.bar + " h-full bg-gradient-to-r from-blue-500 to-cyan-300"}
          style={{ width: first + "%" }}
        />
      </div>
      <MatchDetail read={read} locale={locale} />
      {!!read.scorelines.length && (
        <div>
          <p className="text-sm text-mute">{t.scores}</p>
          <ul className="mt-2 flex flex-wrap gap-2" dir="ltr">
            {read.scorelines.map((s, i) => (
              <li className="badge" key={i}>
                {s.teamA}–{s.teamB} · {s.pct}%
              </li>
            ))}
          </ul>
        </div>
      )}
      {read.factors.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-blue-2">{t.factors} (EN)</summary>
          <ul lang="en" dir="ltr" className="list-disc space-y-1 ps-4 text-sm text-mute">
            {read.factors.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </details>
      )}
      {locale !== "en" && <p className="text-sm text-mute">{t.warning}</p>}
      {(locale === "en" || read.disclaimer !== t.warning) && (
        <p lang="en" dir="ltr" className="text-xs text-mute">
          {read.disclaimer}
        </p>
      )}
      <a
        className="block text-xs text-blue-2 underline"
        href={"https://guessfc.app/esports/match/" + read.matchId}
        rel="noopener noreferrer"
        target="_blank"
        lang="en"
      >
        Powered by GuessFC
      </a>
      {src && (
        <details>
          <summary className="cursor-pointer text-sm text-blue-2">GuessFC · {t.unlock} (EN)</summary>
          <iframe
            src={src}
            width="100%"
            height="320"
            className="border-0"
            loading="lazy"
            referrerPolicy="no-referrer"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            title={t.title}
          />
        </details>
      )}
      <time className="text-xs text-dim" dateTime={read.generatedAt}>
        {new Date(read.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC
      </time>
    </div>
  );
}

export async function PredictionHub({ locale }: { locale: Locale }) {
  const t = predictionText[locale];
  const matches = await schedule();
  const live = enabled() && matches.length > 0;
  warm(matches);
  const [auth, sales] = await Promise.all([
    getMember(),
    live && (await flag("flag.premium_checkout")) && canSell(matches),
  ]);
  const [games, me] = await Promise.all([
    fixtures(matches).catch(() => null),
    auth ? personal(auth.user.id) : null,
  ]);
  const reads = me?.history.length ? await results(me.history) : [];
  games?.sort(
    (a, b) =>
      Number(b.available === true) - Number(a.available === true) || Date.parse(a.date) - Date.parse(b.date),
  );
  const settled = reads.filter((r) => r.correct !== null);
  const language = LOCALE_INFO[locale].htmlLang;
  const path = localizedPath(locale, HUB);
  const url = abs(path);
  const date = (iso: string) =>
    new Date(iso).toLocaleString(language, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
  const price = new Intl.NumberFormat(language, { style: "currency", currency: "USD" });
  const featured = games?.find((g) => g.available) ?? games?.[0];
  const quota = me?.unlimited
    ? "Ultimate · " + t.unlimited
    : me
      ? (me.premium ? "Premium" : t.free) + " · " + me.remaining + " / " + me.limit
      : "";
  return (
    <div className={s.page + " container-x pb-12 pt-6 md:pt-10"}>
      <header id="join" className={s.hero + " scroll-mt-24"}>
        <div className="min-w-0">
          <p className="eyebrow" dir="ltr">
            CS2Police ×{" "}
            <a href="https://guessfc.app/esports/cs2" rel="noopener">
              GuessFC
            </a>
          </p>
          <h1 className="mt-3 max-w-4xl text-3xl font-bold md:text-5xl">{t.title}</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-silver">{t.intro}</p>
          {!me && (
            <div className={s.join + " mt-6"}>
              <a
                className="btn btn-primary"
                rel="nofollow"
                href={"/api/auth/steam/login?next=" + encodeURIComponent(path)}
              >
                {t.login}
              </a>
              <EmailLogin locale={locale} t={t} />
            </div>
          )}
          {me && (
            <p className="mt-3 text-blue-2">
              {t.remaining} <b>{quota}</b>
            </p>
          )}
          {!live && <p className="mt-4 text-sm font-semibold text-amber-200">{t.soon}</p>}
        </div>
        {featured && (
          <MatchSignal
            game={featured}
            label={featured.available ? t.ready : t.fixtures}
            date={date(featured.date)}
          />
        )}
      </header>
      <div className="mt-7 grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0">
          <h2 className="text-2xl font-bold">{t.fixtures}</h2>
          <p className="mt-2 text-sm text-mute">
            {t.form} ·{" "}
            <a href="#plans" className="text-blue-2 underline">
              {t.plans} / Premium / Ultimate
            </a>
          </p>
          <div className="mt-4 space-y-3">
            {!games?.length && <p className="panel p-5 text-mute">{games ? t.empty : t.error}</p>}
            {games?.map((g) => {
              const read = reads.find((r) => r.matchId === g.id);
              return (
                <article
                  data-forecast={
                    g.provider
                      ? g.available === true
                        ? "ready"
                        : g.available === false
                          ? "waiting"
                          : "checking"
                      : "schedule"
                  }
                  id={"match-" + g.id}
                  key={g.id}
                  className={s.match + " panel scroll-mt-24 p-4 sm:p-5"}
                >
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-mute">
                    <time dateTime={g.date}>{date(g.date)}</time>
                    <span dir="auto">
                      <bdi className="font-bold text-cyan-200">CS2</bdi> · {g.event} {g.format && <bdi className="text-blue-2">{g.format}</bdi>}
                    </span>
                  </div>
                  <h3 dir="ltr" className="my-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                    {g.teams.map((team, i) => (
                      <span key={i} className="contents">
                        {i === 1 && <span className="mono text-xs text-dim">VS</span>}
                        <span className={"min-w-0 " + (i ? "text-end" : "")}>
                          <span className={s.mark + " block " + (i ? "ms-auto" : "")}>
                            <TeamMark name={team.name} image={team.image} />
                          </span>
                          <bdi className="text-lg font-bold [overflow-wrap:anywhere]">{team.name}</bdi>
                          <span className={"mt-2 flex gap-1 " + (i ? "justify-end" : "")}>
                            {team.form.map((win, j) => (
                              <span
                                key={j}
                                title={win ? t.win : t.loss}
                                aria-label={win ? t.win : t.loss}
                                role="img"
                                className={
                                  "grid size-5 place-items-center rounded text-xs " +
                                  (win ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300")
                                }
                              >
                                {win ? "✓" : "×"}
                              </span>
                            ))}
                          </span>
                        </span>
                      </span>
                    ))}
                  </h3>
                  <RecentResults game={g} locale={locale} />
                  {read ? (
                    <Pick read={read} locale={locale} panel />
                  ) : (
                    g.provider &&
                    (g.available === false ? (
                      <p className="text-sm text-mute">{t.waiting}</p>
                    ) : me && me.remaining !== 0 ? (
                      <Action locale={locale} matchId={g.id} label={t.unlock} error={t.waiting} />
                    ) : !me ? (
                      <a
                        rel="nofollow"
                        className={g.available ? s.ready : "text-sm text-blue-2 underline"}
                        href="#join"
                      >
                        {g.available ? t.ready : t.unlock} <span aria-hidden="true">↑</span>
                      </a>
                    ) : (
                      <a className="text-blue-2 underline" href="#plans">
                        {t.remaining} 0 · Premium / Ultimate
                      </a>
                    ))
                  )}
                </article>
              );
            })}
          </div>
          <p className="mt-4 text-sm text-mute">
            <a href="https://pandascore.co/" className="underline">
              PandaScore
            </a>{" "}
            ·{" "}
            <Link href="/esports" className="text-blue-2 underline">
              CS2 Esports (EN)
            </Link>
          </p>
        </section>
        <aside id="plans" className="scroll-mt-24 space-y-4">
          <div className="panel p-5">
            <h2 className="text-xl font-bold">{t.plans}</h2>
            {me && (
              <div className="mt-3 text-sm">
                <p>
                  {t.remaining} <strong className="text-blue-2">{quota}</strong>
                </p>
                {me.expiresAt && (
                  <p>
                    {t.expires} {date(me.expiresAt)}
                  </p>
                )}
                {me.upcoming.map((p) => (
                  <p key={p.start} className="mt-2 text-mute">
                    {p.plan} · {date(p.start)} → {date(p.end)}
                  </p>
                ))}
              </div>
            )}
            <p className="mt-4 text-sm text-mute">{t.daily}</p>
            <div className="mt-2 flex items-center justify-between border-t border-line py-3">
              <span>{t.free}</span>
              <b className="mono text-xl">{FREE}</b>
            </div>
            <p className="mb-3 text-sm text-mute">
              {t.renewal} {t.queue}
            </p>
            {(["premium", "ultimate"] as const).map((plan) => {
              const ultimate = plan === "ultimate";
              const name = ultimate ? "Ultimate" : "Premium";
              return (
                <div
                  key={plan}
                  className={
                    "mt-3 rounded-xl border p-4 " +
                    (ultimate ? "border-amber-400/50 bg-amber-400/5" : "border-blue-400/50 bg-blue-400/5")
                  }
                >
                  <div
                    className={
                      "flex flex-wrap items-center justify-between gap-2 font-bold " +
                      (ultimate ? "text-amber-300" : "text-blue-2")
                    }
                  >
                    <strong>{name}</strong>
                    <b>{ultimate ? t.unlimited : PREMIUM}</b>
                  </div>
                  <p className="mt-2 text-2xl font-bold">{price.format(passPrice(passes[plan]) / 100)}</p>
                  <p className="my-3 text-sm text-silver">{t.detail.replace("Premium", name)}</p>
                  {sales && me && !auth?.user.restrictCheckout && (
                    <Action
                      plan={plan}
                      locale={locale}
                      terms={t.terms}
                      label={me.premium && ultimate === me.unlimited ? t.renew : t.buy}
                      error={t.error}
                    />
                  )}
                </div>
              );
            })}
            <p className="mt-4 text-sm leading-6 text-mute">
              {t.risk} {t.supply}
            </p>
            {!me && (
              <a className="btn btn-primary mt-4 w-full" href="#join">
                {t.email}
              </a>
            )}
          </div>
          {reads.length > 0 && (
            <section className="panel p-5">
              <h2 className="font-bold">{t.history}</h2>
              {settled.length > 0 && (
                <p className="my-2 text-mute">
                  {t.accuracy}{" "}
                  <b>
                    {settled.filter((r) => r.correct).length}/{settled.length}
                  </b>
                </p>
              )}
              {reads.map((r) => (
                <details key={r.matchId} className="mt-3">
                  <summary className="cursor-pointer text-sm">
                    {r.names.join(" · ")} {r.correct === null ? "" : r.correct ? "✓" : "×"}
                  </summary>
                  <Pick read={r} locale={locale} />
                </details>
              ))}
            </section>
          )}
        </aside>
      </div>
      {locale === "en" && (
        <section className="prose-cs mt-10 max-w-3xl">
          <h2>How do I get a free esports prediction?</h2>
          <p>
            Choose an upcoming Counter-Strike 2 series marked “Forecast available”. Sign in with Steam or use the
            eight-digit code sent to your email. Open the match to see each team’s estimated chance of winning. No
            payment is needed for your daily pick.
          </p>
          <h3>What happens if a team has too few results?</h3>
          <p>
            When GuessFC lacks enough history for either team, the match stays on the schedule. You can choose
            another match without using your daily pick. An empty form line and a 50–50 forecast mean different
            things. Only the latter is an estimate.
          </p>
          <h3>When can I open another prediction?</h3>
          <p>
            Free and Premium allowances reset at midnight UTC. Checking a saved forecast again costs no extra pick.
            Open your history after the series finishes to compare the original forecast with the result. Ultimate
            removes the daily cap on available forecasts.
          </p>
          <p>
            <Link href="/esports">CS2 results and live scores</Link> ·{" "}
            <Link href="/esports/tournaments">Tournament calendar</Link>
          </p>
        </section>
      )}
      <section className="prose-cs mt-10 max-w-3xl">
        <h2>{t.guide}</h2>
        {t.more.split("\n\n").map((p) => (
          <p key={p}>{p}</p>
        ))}
      </section>
      {locale !== "en" && <TranslationNotice locale={locale} path={HUB} />}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: t.title,
          url,
          description: t.intro,
          applicationCategory: "SportsApplication",
          operatingSystem: "Web",
          inLanguage: language,
          offers: [
            { name: t.free, cents: 0 },
            ...(sales
              ? [
                  { name: "Premium", cents: passPrice(passes.premium) },
                  { name: "Ultimate", cents: passPrice(passes.ultimate) },
                ]
              : []),
          ].map((p) => ({
            "@type": "Offer",
            name: p.name,
            price: (p.cents / 100).toFixed(2),
            priceCurrency: "USD",
            url: url + "#plans",
          })),
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: t.title,
          description: t.intro,
          url,
          inLanguage: language,
          ...(games?.length && {
            mainEntity: {
              "@type": "ItemList",
              itemListElement: games.map((g, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: g.teams.map((o) => o.name).join(" vs "),
                url: url + "#match-" + g.id,
              })),
            },
          }),
        }}
      />
    </div>
  );
}
