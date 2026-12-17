import { Pilot } from "@/components/name-rewards/Pilot";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ConnectedInventory } from "@/components/account/ConnectedInventory";
import { pageUser } from "@/lib/guard";
import { db } from "@/lib/db";
import { STATUS_LABEL } from "@/lib/cases";
import { DELETE_CONFIRM_PHRASE, listNotifications, listSavedConfigs, listSessions, pendingEmail, readPrefs } from "@/lib/account";
import { env } from "@/lib/env";
import { flag, getSetting } from "@/lib/settings";
import { leaderboardStatus } from "@/lib/inventory";
import { fmtUsd } from "@/tools/inventory/shared";
import { Notice } from "@/components/ui";
import { ToolDirectory } from "@/components/ToolDirectory";
import { LIVE_TOOLS } from "@/tools/registry";
import { DEPARTMENT_LABEL, DEPARTMENT_SLUGS } from "@/tools/types";
import BanTracker from "@/tools/steam/BanTracker";
import { ApiButton, DeleteAccount, EmailForm, PrefsForm, SignOutButton } from "@/components/account/AccountClient";
import { ORDER_STATUS, PRODUCT_LABEL } from "@/components/account/orderStatus";
import { ApiKeysTab, WidgetsTab } from "@/components/account/DeveloperTabs";
import { CommandCenter } from "@/components/account/CommandCenter";
import { FavoritesManager } from "@/components/favorites/FavoritesManager";
import { favoritesCatalog } from "@/lib/favorites";
import { TrainingOverview } from "@/components/training/TrainingOverview";
import { getSummary } from "@/lib/training/server";
import { utcDay } from "@/lib/training/stats";
import { readNotificationPrefs } from "@/lib/notify/prefs";
import { listFollows } from "@/lib/esports/follows";
import { NotificationPrefs } from "@/components/notify/NotificationPrefs";
import { FollowButton } from "@/components/esports/FollowButton";

export const metadata = { title: "Your dashboard" };

const TABS = [
  ["profile", "Profile"],
  ["rewards", "Skin rewards"],
  ["companion", "Command Center"],
  ["cases", "Cases"],
  ["watchlist", "Watchlist"],
  ["favorites", "Favorites"],
  ["notifications", "Notifications"],
  ["payments", "Payments"],
  ["saved", "Saved configs"],
  ["training", "Training"],
  ["widgets", "Widgets"],
  ["api", "API keys"],
  ["settings", "Email & alerts"],
  ["privacy", "Privacy & data"],
] as const;
type Tab = (typeof TABS)[number][0];

const fmtD = (d: Date | string) => new Date(d).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const fmtDT = (d: Date | string) => new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";

function Section({ id, title, lead, action, children }: { id: string; title: string; lead?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby={id}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h2 id={id} className="text-xl font-bold">{title}</h2>{lead && <p className="mt-1 text-sm text-mute">{lead}</p>}</div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line-2 p-5 text-center text-sm text-mute">{children}</div>;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ tab?: string; email?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as Tab) : "profile";
  const { user, session } = await pageUser(tab === "profile" ? "/dashboard" : `/dashboard?tab=${tab}`);
  if (user.emailLogin) return <div className="container-x space-y-6 py-10">
    <div className="panel space-y-4 p-6">
      <h1 className="text-3xl font-bold">My predictions</h1>
      <p className="break-all text-mute">{user.email}</p>
      <Link href="/cs2-predictions#plans" className="btn btn-primary">My plan and forecasts</Link>
      <SignOutButton />
    </div>
    <PaymentsTab userId={user.id}/>
    <div className="panel space-y-4 p-6">
      <a className="btn btn-ghost" href="/api/account/export" download rel="nofollow">Download my data (JSON)</a>
      <p>Deleting your account removes access to your passes and predictions. Payment records are retained.</p>
      <DeleteAccount phrase={DELETE_CONFIRM_PHRASE}/>
    </div>
  </div>;
  const unread = await db.notification.count({ where: { userId: user.id, readAt: null } });

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {user.avatarUrl ? <img src={user.avatarUrl} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-xl border border-line-2" /> : <span aria-hidden="true" className="display flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-line-2 bg-panel text-xl font-bold text-blue-2">{user.personaName.slice(0, 1).toUpperCase()}</span>}
          <div className="min-w-0">
            <p className="eyebrow">Your account</p>
            <h1 className="truncate text-2xl font-bold md:text-3xl">{user.personaName}</h1>
            <Link href="/cs2-predictions" className="text-sm text-blue-2 underline">Match predictions · GuessFC</Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/match-review" className="btn btn-ghost">Match review &amp; AI coach</Link>
          <Link href="/match-review/demos" className="btn btn-ghost">Demo analysis</Link>
          <Link href="/vault" className="btn btn-ghost">Config vault</Link>
          <Link href="/dashboard/share-cards" className="btn btn-ghost">Share cards</Link>
          <Link href="/skins/portfolio" className="btn btn-ghost">My skins</Link>
          <Link href="/teams?tab=teams" className="btn btn-ghost">Teams &amp; Team Finder</Link>
          <Link href="/tournaments" className="btn btn-ghost">Tournaments</Link>
          <Link href="/match-prep" className="btn btn-ghost">Before match</Link>
          <Link href="/report-now" className="btn btn-primary">Prepare a report</Link>
        </div>
      </header>

      <nav aria-label="Dashboard sections" className="-mx-4 mt-6 overflow-x-auto px-4 md:mx-0 md:px-0">
        <ul className="flex w-max gap-1.5 border-b border-line pb-px">
          {TABS.map(([k, label]) => (
            <li key={k}>
              <Link href={k === "profile" ? "/dashboard" : `/dashboard?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-t-lg border-b-2 px-3 text-sm font-semibold ${tab === k ? "border-blue bg-[rgba(66,141,255,.1)] text-silver" : "border-transparent text-mute hover:text-silver"}`}>
                {label}
                {k === "notifications" && unread > 0 && <span className="badge badge-blue !px-1.5 !py-0">{unread}<span className="sr-only"> unread</span></span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-6 grid min-w-0 gap-6">
        {tab === "rewards" && <Pilot userId={user.id} />}
        {tab === "profile" && <ProfileTab user={user} sessionId={session.id} />}
        {tab === "companion" && <Section id="companion-h" title="Your Command Center" lead="Your widgets, in the order you choose. Each one says where its numbers come from: Steam, your own entries, your saved results or an estimate."><CommandCenter user={user} /></Section>}
        {tab === "cases" && <CasesTab userId={user.id} />}
        {tab === "watchlist" && (
          <Section id="wl-h" title="Watchlist" lead="Private monitoring of public Steam ban records. A change never shows which game it applies to, why it happened, or that a report caused it.">
            <BanTracker />
          </Section>
        )}
        {tab === "favorites" && (
          <Section id="fav-h" title="Favorites" lead="Starred tools, maps and categories saved to your account, plus tools you recently used in this browser.">
            <FavoritesManager catalog={favoritesCatalog()} headingLevel={3} />
          </Section>
        )}
        {tab === "notifications" && <NotificationsTab userId={user.id} />}
        {tab === "payments" && <PaymentsTab userId={user.id} />}
        {tab === "saved" && <SavedTab userId={user.id} />}
        {tab === "training" && <><TrainingTab userId={user.id} /><Link href="/supporter" className="text-blue-2 underline">Download your supporter training log</Link></>}
        {tab === "widgets" && <WidgetsTab userId={user.id} />}
        {tab === "api" && <ApiKeysTab userId={user.id} />}
        {tab === "settings" && <SettingsTab user={user} emailParam={sp.email} />}
        {tab === "privacy" && <PrivacyTab role={user.role} steamId={user.steamId} />}
      </div>
    </div>
  );
}

type U = Awaited<ReturnType<typeof pageUser>>["user"];

async function ProfileTab({ user, sessionId }: { user: U; sessionId: string }) {
  const sessions = await listSessions(user.id, sessionId);
  const others = sessions.filter((s) => !s.current).length;
  return (
    <>
      <Section id="pf-h" title="Profile" lead="These are the public Steam details we received when you signed in. To change your name or avatar, change them on Steam and sign in again.">
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0"><dt className="text-dim">Steam name</dt><dd className="break-words text-silver">{user.personaName}</dd></div>
          <div className="min-w-0"><dt className="text-dim">SteamID64</dt><dd className="mono break-all text-silver">{user.steamId}</dd></div>
          <div className="min-w-0"><dt className="text-dim">Member since</dt><dd className="text-silver">{fmtD(user.createdAt)}</dd></div>
          <div className="min-w-0"><dt className="text-dim">Steam profile</dt><dd><a className="text-blue-2 underline underline-offset-2" href={`https://steamcommunity.com/profiles/${user.steamId}`} target="_blank" rel="noopener nofollow">Open on steamcommunity.com</a></dd></div>
        </dl>
        {(user.restrictReporting || user.restrictCheckout) && <div className="mt-4"><Notice tone="warn" title="Restrictions on this account">{[user.restrictReporting && "Report preparation is restricted.", user.restrictCheckout && "Checkout is restricted."].filter(Boolean).join(" ")} You can appeal through the <Link className="underline" href="/contact">contact form</Link> (category “Account appeal”).</Notice></div>}
        <div className="mt-5 flex flex-wrap gap-2">
          <SignOutButton />
          {user.role !== "USER" && <Link href="/admin" className="btn btn-ghost" rel="nofollow">Admin control center</Link>}
        </div>
      </Section>

      <Suspense fallback={<p role="status" className="panel p-4 text-sm text-mute">Checking your CS2 inventory value…</p>}>
        <ConnectedInventory steamId={user.steamId} />
      </Suspense>

      <Section id="ss-h" title="Signed-in sessions" lead="Every browser currently signed in to your account. We keep a shortened browser description and timestamps — never your IP address in readable form."
        action={others > 0 ? <ApiButton url="/api/account/sessions" method="DELETE" label="Sign out everywhere else" confirm={`Sign out of ${others} other ${others === 1 ? "session" : "sessions"}? This browser stays signed in.`} confirmLabel="Sign out the others" /> : undefined}>
        <ul className="grid gap-2">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-silver">{s.browser}{s.current && <span className="badge badge-ok ml-2">This browser</span>}</p>
                <p className="text-mute">Signed in {fmtDT(s.createdAt)} · last active {fmtDT(s.lastSeenAt)}</p>
              </div>
              {s.current
                ? <span className="text-xs text-dim">Use “Sign out” above</span>
                : <ApiButton url={`/api/account/sessions/${s.id}`} method="DELETE" label="Revoke" busyLabel="Revoking…" fail="Could not revoke that session." />}
            </li>
          ))}
        </ul>
        {others === 0 && <p className="hint">No other sessions are active.</p>}
      </Section>
    </>
  );
}

async function CasesTab({ userId }: { userId: string }) {
  const cases = await db.case.findMany({ where: { reporterId: userId, removedAt: null }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <Section id="cs-h" title="Your cases" lead="Saved when you mass report. A paid case is watched for 90 days and you are notified if a public ban appears." action={<Link href="/report-now" className="btn btn-ghost btn-sm">New case</Link>}>
      {cases.length === 0 ? (
        <Empty><p>You have not prepared any cases yet.</p><Link href="/report-now" className="btn btn-primary mt-3">Prepare your first report</Link></Empty>
      ) : (
        <ul className="grid gap-2">
          {cases.map((c) => (
            <li key={c.id}>
              <Link href={`/cases/${c.publicId}`} className="panel-hover flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-line p-3">
                <span className="min-w-0">
                  <span className="mono block font-semibold text-silver">{c.publicId}{c.enhanced && <span className="badge badge-blue ml-2">Enhanced</span>}</span>
                  <span className="block break-words text-sm text-mute">{c.targetName ?? "Unknown player"} · <span className="mono">{c.targetSteamId}</span></span>
                </span>
                <span className="min-w-0 text-sm sm:text-right">
                  <span className={`badge !whitespace-normal ${c.status === "PREPARED" ? "badge-blue" : c.status === "USER_MARKED_SUBMITTED" ? "badge-ok" : ""}`}>{STATUS_LABEL[c.status]}</span>
                  <span className="mt-1 block text-dim">Prepared {fmtD(c.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

async function NotificationsTab({ userId }: { userId: string }) {
  const [items, prefs, follows] = await Promise.all([listNotifications(userId, 100), readNotificationPrefs(userId), listFollows(userId)]);
  const unread = items.filter((n) => !n.read).length;
  return (
    <>
    <Section id="ns-h" title="Notification settings" lead="Choose what we tell you about and where: in-app, email or browser push. Everything is off until you switch it on.">
      <NotificationPrefs initial={prefs} />
    </Section>
    <Section id="fl-h" title="Teams and tournaments you follow" lead="Used for match reminders, the “My teams” filter on the esports schedule and your daily briefing.">
      {follows.teams.length + follows.tournaments.length === 0 ? <Empty>You do not follow any team or tournament yet. Use the star on the <Link className="text-blue-2 underline" href="/esports">esports pages</Link>.</Empty> : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {follows.teams.map((t) => <li key={`t${t.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line p-3"><Link className="min-w-0 truncate text-silver underline-offset-4 hover:underline" href={`/esports/teams/${t.slug}`}>{t.name}</Link><FollowButton kind="team" id={t.id} name={t.name} initial compact /></li>)}
          {follows.tournaments.map((t) => <li key={`r${t.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line p-3"><Link className="min-w-0 truncate text-silver underline-offset-4 hover:underline" href={`/esports/tournaments/${t.slug}`}>{t.leagueName ? `${t.leagueName} · ` : ""}{t.name}</Link><FollowButton kind="tournament" id={t.id} name={t.name} initial compact /></li>)}
        </ul>
      )}
    </Section>
    <Section id="nt-h" title="Notifications" lead="Messages from CS2Police about your account, orders and watched accounts." action={unread > 0 ? <ApiButton url="/api/account/notifications" payload={{ all: true }} label="Mark all as read" /> : undefined}>
      {items.length === 0 ? <Empty>No notifications yet.</Empty> : (
        <ul className="grid gap-2">
          {items.map((n) => (
            <li key={n.id} className={`rounded-xl border p-3 ${n.read ? "border-line" : "border-line-2 bg-[rgba(66,141,255,.07)]"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 break-words font-semibold text-silver">{!n.read && <span className="badge badge-blue mr-2">New</span>}{n.subject}</p>
                {!n.read && <ApiButton url="/api/account/notifications" payload={{ ids: [n.id] }} label="Mark as read" />}
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#cdd8ea]">{n.body}</p>
              <p className="mt-1 text-xs text-dim">{fmtDT(n.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
    </>
  );
}

async function PaymentsTab({ userId }: { userId: string }) {
  const orders = await db.order.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <Section id="py-h" title="Payment receipts and transaction history" lead="Every order on your account. A pending order is not a paid order: only “Paid” means the payment was confirmed on-chain and delivered.">
      {orders.length === 0 ? <Empty>You have no orders.</Empty> : (
        <>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Your orders</caption>
              <thead><tr><th scope="col">Order</th><th scope="col">Date</th><th scope="col">Product</th><th scope="col">Price</th><th scope="col">Currency</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {orders.map((o) => {
                  const st = ORDER_STATUS[o.status];
                  return (
                    <tr key={o.id}>
                      <td><Link className="mono whitespace-nowrap text-blue-2 underline underline-offset-2" href={`/checkout/${o.publicId}`}>{o.publicId}</Link></td>
                      <td className="whitespace-nowrap">{fmtD(o.createdAt)}</td>
                      <td className="min-w-[10rem]">{PRODUCT_LABEL[o.product] ?? o.product}</td>
                      <td className="mono whitespace-nowrap">${(o.priceUsdCents / 100).toFixed(2)} USD</td>
                      <td className="mono uppercase">{o.payCurrency ?? "—"}</td>
                      <td className="min-w-[13rem]"><span className={`badge !whitespace-normal ${st.tone}`}>{o.product.startsWith("guessfc_") && o.status === "CONFIRMED" ? "Paid" : st.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="hint">Open an order for its full status and receipt details. Questions about a payment? <Link className="underline" href="/contact">Contact support</Link> with the order ID. See also <Link className="underline" href="/refund-policy">Payments &amp; refunds</Link>.</p>
        </>
      )}
    </Section>
  );
}

async function SavedTab({ userId }: { userId: string }) {
  const configs = await listSavedConfigs(userId);
  return (
    <Section id="sv-h" title="Saved tools and configs" lead="Configurations you saved from a tool while signed in. Up to 50; delete any you no longer need.">
      {configs.length === 0 ? <Empty><p>Nothing saved yet. Tools that support saving show a “Save to account” option when you are signed in.</p><Link href="/tools" className="btn btn-ghost mt-3">Browse tools</Link></Empty> : (
        <ul className="grid gap-2">
          {configs.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
              <div className="min-w-0 text-sm">
                <p className="break-words font-semibold text-silver">{c.name}</p>
                <p className="text-mute"><span className="mono break-all">{c.tool}</span> · saved {fmtD(c.createdAt)}</p>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {c.tool === "config-vault" ? <Link href="/vault" className="btn btn-ghost btn-sm">Open in vault</Link> : <Link href={`/${c.tool}`} className="btn btn-ghost btn-sm">Open tool</Link>}
                <ApiButton url={`/api/saved-configs/${c.id}`} method="DELETE" label="Delete" confirm={`Delete “${c.name}”?`} confirmLabel="Delete" fail="Could not delete that configuration." />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

async function TrainingTab({ userId }: { userId: string }) {
  const t = await getSummary(userId);
  return (
    <Section id="tr-h" title="Training" lead="Results from the Training Academy drills saved while you were signed in. Days are counted in UTC."
      action={<Link href="/training" className="btn btn-ghost btn-sm">Today’s challenges</Link>}>
      <TrainingOverview records={t.records} today={utcDay(Date.now())} weeklyGoal={t.profile.weeklyGoal} achievements={t.achievements} scope="account" />
      <div className="mt-6 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line p-3">
        <p className="min-w-0 max-w-2xl text-sm text-[#cdd8ea]">{t.profile.leaderboardOptIn ? "You are on the weekly training leaderboards under your Steam name." : "You are not on the weekly training leaderboards. Joining is optional and shows only your Steam name and best weekly results."}</p>
        <ApiButton url="/api/training/profile" payload={{ leaderboardOptIn: !t.profile.leaderboardOptIn }} label={t.profile.leaderboardOptIn ? "Leave the leaderboards" : "Join the leaderboards"} />
      </div>
    </Section>
  );
}

async function SettingsTab({ user, emailParam }: { user: U; emailParam?: string }) {
  const [pending, emailOn] = await Promise.all([pendingEmail(user.id), flag("flag.email_notifications")]);
  return (
    <>
      {emailParam === "verified" && <Notice tone="ok" title="Email address verified">Your email address is now verified on your account.</Notice>}
      {emailParam === "invalid" && <Notice tone="danger" title="That verification link did not work">The link is invalid, already used or older than 24 hours. Request a new one below.</Notice>}
      <Section id="np-h" title="Notification preferences" lead={<>Everything is off until you switch it on. We do not send marketing email. Daily briefing, training and match reminders and browser push are set in <Link className="text-blue-2 underline" href="/dashboard?tab=notifications">Notifications</Link>.</>}>
        <PrefsForm initial={readPrefs(user.notifyPrefs)} emailVerified={!!user.emailVerifiedAt} />
      </Section>
      <Section id="em-h" title="Email address (optional)" lead="You never need an email address to use CS2Police. Add one only if you want notifications by email or replies to support requests.">
        {!emailOn && <div className="mb-4"><Notice tone="warn">Email delivery is not enabled on the service yet, so verification links cannot be sent right now. You can try, and we will tell you plainly if nothing was sent.</Notice></div>}
        <EmailForm email={user.email} verified={!!user.emailVerifiedAt} pending={pending} />
      </Section>
    </>
  );
}

async function PrivacyTab({ role, steamId }: { role: U["role"]; steamId: string }) {
  const [evidenceDays, archDays] = await Promise.all([getSetting("retention.evidence_days"), getSetting("retention.archived_case_days")]);
  const board = /^\d{17}$/.test(steamId) ? await leaderboardStatus(steamId) : null;
  return (
    <>
      <Section id="an-h" title="Analytics">
        <p className="text-sm leading-relaxed text-[#cdd8ea]">CS2Police measures page views without cookies and without storing your IP address: each visit is counted under a hashed visitor ID that changes every day. If your browser sends <strong className="text-silver">Do Not Track</strong> or <strong className="text-silver">Global Privacy Control</strong>, page views from it are not recorded at all — there is nothing to switch off here.{env.gtmId || env.clarityId ? " Public pages also load third-party measurement scripts (listed in the privacy notice), which are never loaded on your dashboard, cases, checkout or lookups and are skipped entirely under the same two browser signals." : ""} Details are in the <Link className="text-blue-2 underline underline-offset-2" href="/privacy">privacy notice</Link>.</p>
      </Section>
      <Section id="lb-h" title="Inventory leaderboard" lead="The public leaderboard lists Steam accounts whose profile and CS2 inventory are public. You can remove your account with one click; it then stays off until you re-enable it yourself."
        action={board?.excludedBy === "self"
          ? <ApiButton url="/api/inventory/leaderboard" method="POST" label="List my account again" />
          : board && !board.excluded ? <ApiButton url="/api/inventory/leaderboard" method="DELETE" label="Remove my account from the leaderboard" /> : undefined}>
        <p className="text-sm leading-relaxed text-[#cdd8ea]">
          {!board ? "This account has no Steam ID, so it cannot be listed."
            : board.excluded ? (board.excludedBy === "self" ? "You removed your account. It is not listed and is never added again by lookups or discovery." : "Your account is excluded from the leaderboard by the site team.")
            : board.listed ? `Your account is listed${board.totalUsdCents !== null ? ` with an estimated value of ${fmtUsd(board.totalUsdCents)}` : ""}.`
            : `Your account is not listed right now. Accounts appear when the Steam profile and inventory are public and the estimated value is at least ${fmtUsd(board.minUsdCents)}.`}
          {" "}Setting your Steam inventory to private also removes it at the next refresh. <Link className="text-blue-2 underline underline-offset-2" href="/inventory-leaderboard">View the leaderboard</Link>.
        </p>
      </Section>
      <Section id="ex-h" title="Export your data" lead="A JSON file with everything linked to your account: profile, cases with your own notes, watchlist, orders, entitlements, notifications, support tickets, saved configs and session history. Secrets such as session tokens are never included.">
        <a className="btn btn-ghost" href="/api/account/export" download rel="nofollow">Download my data (JSON)</a>
      </Section>
      <Section id="rt-h" title="Retention">
        <ul className="grid gap-1.5 text-sm text-[#cdd8ea]">
          <li>• Case notes and organised evidence are stored encrypted and removed automatically {evidenceDays} days after they are added.</li>
          <li>• Archived cases are deleted {archDays} days after archiving. You can delete any case yourself at any time from its page.</li>
          <li>• Expired or revoked sessions are purged after 30 days.</li>
        </ul>
      </Section>
      <Section id="dl-h" title="Delete your account" lead="Deletes your cases and notes, watchlist, saved configurations and notifications, signs you out everywhere and anonymises your account record. Order records are kept because we must keep accounting records.">
        {role === "OWNER" ? (
          <Notice tone="warn" title="The owner account cannot delete itself">The service must always have an owner, so self-deletion is switched off for this account. Transfer ownership to another staff member first; after that, this account can be deleted here.</Notice>
        ) : (
          <>
            <ul className="mb-4 grid gap-1.5 text-sm text-mute">
              <li>• If you bought an Enhanced Report, access to it ends with the account.</li>
              <li>• Your SteamID stays on the anonymised record so the account is not silently re-created. Signing in again with this Steam account will be refused; contact support if you later want to come back.</li>
              <li>• Your own messages in support tickets are blanked and your contact address is removed; staff replies are kept.</li>
            </ul>
            <DeleteAccount phrase={DELETE_CONFIRM_PHRASE} />
          </>
        )}
      </Section>
    </>
  );
}
