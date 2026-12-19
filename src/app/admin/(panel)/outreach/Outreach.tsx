"use client";
import { useEffect, useState } from "react";
import { useAdminApi } from "@/components/admin/adminFetch";
import {
  allowedChange,
  categories,
  contactPage,
  matchesCategory,
  previousBetting,
  skinBetting,
  channels,
  declined,
  deck,
  defaultSubject,
  fresh,
  identity,
  initial,
  lead,
  packages,
  placementOffers,
  type Placement,
  pitch,
  replied,
  restricted,
  stages,
  templates,
  type Contact,
  type Lead,
} from "@/lib/outreach/model";
import { importRows, exportDrafts } from "@/lib/outreach/files";

const btn = "btn btn-ghost btn-sm",
  primary = "btn btn-primary btn-sm";
const options = (a: readonly string[]) =>
  a.map((s) => <option key={s}>{s}</option>);
type Props = {
  skinOnly: boolean;
  initialRows: Lead[];
  today: string;
  audienceVerified: boolean;
  replyDefault: string;
};
export default function Outreach({
  initialRows,
  skinOnly,
  today,
  audienceVerified,
  replyDefault,
}: Props) {
  const { call, dialog } = useAdminApi();
  const [replyTo, setReplyTo] = useState(replyDefault);
  // Accept "Name <me@site.com>", "mailto:me@site.com" or stray spaces: only the address itself is used.
  const replyAddress = (replyTo.match(/[^\s<>,;:"']+@[^\s<>,;:"']+\.[A-Za-z]{2,}/)?.[0] ?? "").replace(/\.+$/, "");
  const [rows, setRows] = useState(initialRows);
  const [saved, setSaved] = useState(
    () => new Map(initialRows.map((l) => [identity(l), l])),
  );
  const [selected, select] = useState(identity(initialRows[0]));
  const [q, search] = useState(""),
    [cat, filter] = useState(skinOnly ? skinBetting : ""),
    [stage, status] = useState(""),
    [route, channel] = useState("");
  const [notice, tell] = useState(""),
    [busy, lock] = useState(false);
  const [uploadCategory, chooseCategory] =
      useState<Contact["category"]>(skinBetting),
    [csv, setCSV] = useState("");
  const [body, setBody] = useState(templates.Standard),
    [title, setTitle] = useState(defaultSubject);
  const [campaignPackage, setCampaignPackage] = useState<Placement | "">("");
  const [include, attach] = useState(true),
    [files, setFiles] = useState<File[]>([]);
  const dirty = rows.filter((l) => saved.get(identity(l)) !== l);
  useEffect(() => {
    if (!dirty.length) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty.length]);
  const due = (l: Lead) =>
    !!l.followUp && l.followUp <= today && !declined(l) && l.stage !== "Won";
  const list = rows.filter((row) => {
    const l = saved.get(identity(row))!;
    return matches(l);
  });
  function matches(l: Lead) {
    return (
      matchesCategory(l, cat) &&
      (!stage || (stage === "Due" ? due(l) : stage === l.stage)) &&
      (!route ||
        (route === "Email"
          ? l.email
          : route === "Website only"
            ? !l.email
            : l.channel === route)) &&
      [l.name, l.source, l.email]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase().trim())
    );
  }
  const active = list.find((l) => identity(l) === selected) ?? list[0];
  const blocked = new Set(
    rows
      .filter((l) => l.stage === "Do not contact" && l.email)
      .map((l) => l.email.toLowerCase()),
  );
  const canUse = (l: Lead) =>
    !declined(l) &&
    !blocked.has(l.email.toLowerCase()) &&
    saved.get(identity(l))?.stage !== "Do not contact";
  const batch = list.filter(
    (l) =>
      !previousBetting(l) &&
      fresh(l) &&
      canUse(l) &&
      fresh(saved.get(identity(l))!),
  );
  const current = rows.filter((l) => !previousBetting(l));
  const count = current.filter((l) => l.category === skinBetting).length;
  function replace(changes: Lead[]) {
    const map = new Map(changes.map((l) => [identity(l), l]));
    setRows((prev) => prev.map((l) => map.get(identity(l)) ?? l));
  }
  function update(patch: Partial<Lead>) {
    select(identity(active));
    replace([{ ...active, ...patch }]);
    tell("");
  }
  async function run(fn: () => Promise<string>) {
    lock(true);
    tell("Working…");
    try {
      tell(await fn());
    } catch (e) {
      tell(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  async function post(payload: object) {
    const res = await call("/api/admin/outreach", "POST", payload);
    if (!res.ok) throw new Error(res.error);
  }
  function validate(group: Lead[]) {
    if (!group.length || group.length > 250)
      throw new Error("Select between 1 and 250 sites.");
    return group.map((l) => {
      const result = lead.safeParse(l);
      if (!result.success)
        throw new Error(
          l.name +
            " · " +
            result.error.issues[0].path.join(" ") +
            " · " +
            result.error.issues[0].message,
        );
      const reason = allowedChange(l, saved.get(identity(l)));
      if (reason) throw new Error(l.name + " · " + reason);
      return result.data;
    });
  }
  async function save(group: Lead[]) {
    const checked = validate(group);
    if (
      group.some((l) => l.stage === "Do not contact") &&
      !confirm("Permanently suppress these opt-outs from outreach?")
    )
      return "Cancelled.";
    await post({ action: "save", rows: checked });
    const next = checked.map((l) => ({ ...l, revision: l.revision + 1 }));
    replace(next);
    setSaved(
      new Map([...saved, ...next.map((l) => [identity(l), l] as const)]),
    );
    return "Saved " + group.length + " record(s).";
  }
  async function upload() {
    const { rows: contacts, skipped } = importRows(csv, uploadCategory, rows);
    if (!contacts.length)
      return "No new sites. Skipped " + skipped + " duplicates.";
    if (
      !confirm(
        "Import " +
          contacts.length +
          " new websites? " +
          skipped +
          " duplicates will be skipped.",
      )
    )
      return "Cancelled.";
    await post({ action: "import", contacts });
    const added = contacts.map((c) => ({
      ...initial(c, audienceVerified),
      revision: 1,
    }));
    setSaved(
      new Map([...saved, ...added.map((l) => [identity(l), l] as const)]),
    );
    setRows([...added, ...rows]);
    filter(added.every((l) => l.category === skinBetting) ? skinBetting : "");
    status("");
    channel("");
    search("");
    select(identity(added[0]));
    setCSV("");
    return (
      "Imported " +
      added.length +
      " websites. Skipped " +
      skipped +
      " duplicates. Check their contact details before use."
    );
  }
  const mailable = batch.filter((l) => l.email).slice(0, 250);
  async function sendAll() {
    const checked = validate(mailable);
    if (!replyAddress) throw new Error("Enter your own email address in the “Replies go to” box first.");
    if (!confirm("Send " + checked.length + " emails now? Replies will go to " + replyAddress + "."))
      return "Nothing was sent.";
    const replyTo = replyAddress;
    // Sent in groups of 20 so each request finishes well inside the browser's time limit.
    const results: { domain: string; status: string; detail?: string; lead?: Lead }[] = [];
    for (let i = 0; i < checked.length; i += 20) {
      tell("Sending " + Math.min(i + 20, checked.length) + " of " + checked.length + "…");
      const res = await call<{ results: typeof results }>(
        "/api/admin/outreach", "POST", { action: "send", rows: checked.slice(i, i + 20), replyTo },
      );
      if (!res.ok) {
        if (!results.length) throw new Error(res.error);
        results.push({ domain: "remaining " + (checked.length - i), status: "FAILED", detail: res.error });
        break;
      }
      results.push(...res.data.results);
    }
    const changed = results.flatMap((r) => (r.lead ? [r.lead] : []));
    replace(changed);
    setSaved((prev) => { const m = new Map(prev); for (const l of changed) m.set(identity(l), l); return m; });
    const sent = results.filter((r) => r.status === "SENT").length;
    const failed = results.filter((r) => r.status !== "SENT");
    return (
      "Sent " + sent + " of " + results.length + ". Sent prospects are marked Contacted with a follow-up in 7 days." +
      (failed.length ? " Not sent: " + failed.map((r) => r.domain + " (" + (r.detail ?? r.status) + ")").join(", ") + "." : "")
    );
  }
  async function download(group: Lead[]) {
    const checked = validate(group);
    if (!checked.every(canUse))
      throw new Error("Suppressed prospects cannot be exported.");
    await post({ action: "check", rows: checked });
    await exportDrafts(checked, include, files);
    return (
      "Prepared " +
      group.length +
      " draft(s). Nothing was sent or marked contacted."
    );
  }
  function apply(group: Lead[]) {
    if (!body.trim() || !title.trim())
      return tell("Enter a subject and message.");
    if (
      !confirm(
        "Replace the subject and message for " +
          group.length +
          " prospect(s)" +
          (campaignPackage ? " and select “" + campaignPackage + "”" : "") +
          "? Review edits before saving.",
      )
    )
      return;
    replace(
      group.map((l) => {
        const placement = campaignPackage || l.placement;
        return {
          ...l,
          placement,
          ...pitch(l, placement, body, title, audienceVerified),
        };
      }),
    );
    tell("Applied locally. Review and save the drafts.");
  }
  const previous = active && saved.get(identity(active))!;
  const canQuote = previous && replied(previous) && replied(active);
  return (
    <div className="min-w-0 space-y-4 text-sm">
      {dialog}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {(
          [
            ["Websites", current.length],
            [skinBetting, count],
            ["Reply received", current.filter(replied).length],
            ["Follow-ups due", current.filter(due).length],
          ] as const
        ).map(([name, n]) => (
          <div key={name} className="panel p-3">
            <div className="text-mute">{name}</div>
            <strong className="text-2xl">{n}</strong>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          className={btn}
          disabled={busy}
          onClick={() => {
            filter(skinBetting);
            search("");
            status("");
            channel("");
            tell("");
          }}
        >
          Show CS skin betting ({count})
        </button>
        <a href={deck} target="_blank" rel="noreferrer" className={btn}>
          View placement guide (PDF)
        </a>
        <a
          target="_blank"
          rel="noreferrer"
          className={btn}
          href="/admin/support"
        >
          Partnership inbox
        </a>
        <button
          className={primary}
          disabled={busy || !dirty.length}
          onClick={() => run(() => save(dirty))}
        >
          Save all changes ({dirty.length})
        </button>
        <label className="flex items-center gap-2 text-sm">
          Replies go to
          <input
            className="input w-64"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-label="Address that receives replies"
            value={replyTo}
            onChange={(e) => setReplyTo(e.target.value)}
          />
        </label>
        <button
          className={primary}
          disabled={busy || !mailable.length || dirty.length > 0 || !replyAddress}
          title={dirty.length ? "Save your changes first." : !replyAddress ? "Enter the address that should receive replies." : "Sends every unsent draft in the current list that has an email address."}
          onClick={() => run(sendAll)}
        >
          Email all unsent ({mailable.length})
        </button>
      </div>
      <div
        className="sticky top-2 z-10 rounded-lg bg-[#13243b] px-3 py-2 text-silver"
        role="status"
      >
        {notice ||
          "Founding partner campaign · review each draft before sending."}
      </div>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <details className="panel p-4">
          <summary className="cursor-pointer font-bold">
            Import websites · CSV or paste a list
          </summary>
          <div className="mt-3 space-y-3">
            <p>
              Up to 250 new websites per import. Use one domain per line or a
              CSV with name,website,email,category. Email and category are
              optional. Use “CS skin betting” for sites that take CS skins. Use
              published business contacts only.
            </p>
            <label className="label">
              Default category
              <select
                className="select"
                value={uploadCategory}
                onChange={(e) =>
                  chooseCategory(e.target.value as Contact["category"])
                }
              >
                {options(categories)}
              </select>
            </label>
            <input
              aria-label="Upload websites"
              type="file"
              accept=".csv,.txt,.tsv"
              className="w-full"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  void run(async () => {
                    if (f.size > 500000)
                      throw new Error("Use a file smaller than 500 KB.");
                    setCSV(await f.text());
                    return "Review the list before import.";
                  });
                e.target.value = "";
              }}
            />
            <textarea
              aria-label="Websites"
              rows={5}
              className="textarea"
              placeholder={
                "name,website,email,category\nExample,example.com,partners@example.com,Skins"
              }
              value={csv}
              onChange={(e) => setCSV(e.target.value)}
            />
            <button
              className={primary}
              disabled={!csv.trim()}
              onClick={() => run(upload)}
            >
              Import websites
            </button>
          </div>
        </details>
        <div className="panel space-y-3 p-4">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <input
              aria-label="Search prospects"
              className="input"
              placeholder="Company, domain or email"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Category"
              className="select"
              value={cat}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All categories</option>
              {options(categories)}
              {rows.length > current.length && (
                <option value="Previous">Previous betting list</option>
              )}
            </select>
            <select
              aria-label="Contact route"
              className="select"
              value={route}
              onChange={(e) => channel(e.target.value)}
            >
              <option value="">All routes</option>
              {options(["Email", "Website only", ...channels])}
            </select>
            <select
              aria-label="Filter stage"
              className="select"
              value={stage}
              onChange={(e) => status(e.target.value)}
            >
              <option value="">All stages</option>
              {options(["Due", ...stages])}
            </select>
          </div>
          {cat === skinBetting && (
            <p className="text-mute">
              CS2 skin betting only. Case opening and skin trading have separate
              filters. Website-only entries link to a program or contact page.
              Confirm an advertising contact before sending.
            </p>
          )}
          {cat === "Previous" && (
            <p className="text-mute">
              Previously saved records. Excluded from active lists and bulk
              exports.
            </p>
          )}
          <details>
            <summary className="cursor-pointer font-bold">
              Campaign wording · customize the filtered list
            </summary>
            <div className="mt-3 space-y-3">
              <p className="text-mute">
                Choose a starting point or edit freely. Use{" "}
                {"{name}, {category}, {topic}, {package}, {idea}, {ask}"}. The
                message adapts to the company and package. A signature and
                opt-out line are added automatically.
              </p>
              <label className="label">
                Campaign package
                <select
                  className="select"
                  aria-label="Campaign package"
                  value={campaignPackage}
                  onChange={(e) =>
                    setCampaignPackage(e.target.value as Placement | "")
                  }
                >
                  <option value="">Keep each prospect’s package</option>
                  {options(packages)}
                </select>
              </label>
              {campaignPackage && (
                <p className="text-mute">
                  The pitch will propose {placementOffers[campaignPackage]}.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {Object.entries(templates).map(([k, v]) => (
                  <button className={btn} key={k} onClick={() => setBody(v)}>
                    {k}
                  </button>
                ))}
              </div>
              <input
                className="input"
                aria-label="Template subject"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <textarea
                className="textarea"
                aria-label="Template body"
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  className={btn}
                  disabled={!active || !canUse(active)}
                  onClick={() => apply([active])}
                >
                  Apply to selected site
                </button>
                <button
                  className={btn}
                  disabled={!batch.length || batch.length > 250}
                  onClick={() => apply(batch)}
                >
                  Apply to {batch.length} unsent
                </button>
              </div>
            </div>
          </details>
          <details open>
            <summary className="cursor-pointer font-bold">
              Attachments &amp; export
            </summary>
            <div className="mt-3 space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={include}
                  onChange={(e) => attach(e.target.checked)}
                />
                Attach placement guide (4 pages, no prices)
              </label>
              <label className="label">
                Extra PDFs or images · local to this tab, up to 5 MB total
                <input
                  type="file"
                  className="mt-2 block w-full"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                />
              </label>
              <p className="text-mute">
                Each address gets a separate .eml draft for a compatible mail
                app. Website submissions get text and files in a ZIP. Review
                attachments for prices. Never send a price before a reply.
              </p>
              <button
                className={btn}
                disabled={!batch.length || batch.length > 250}
                onClick={() => run(() => download(batch))}
              >
                Export {batch.length} unsent ·{" "}
                {batch.filter((l) => l.email).length} with email
              </button>
            </div>
          </details>
        </div>
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(220px,0.7fr)_minmax(0,1.7fr)]">
          <section className="panel min-w-0 p-3">
            <h2 className="mb-2 font-bold">{list.length} prospects</h2>
            <div className="max-h-56 overflow-y-auto lg:max-h-[780px]">
              {list.map((l) => (
                <button
                  key={identity(l)}
                  aria-pressed={active === l}
                  className={
                    "mb-1 block w-full rounded-lg p-3 text-left [overflow-wrap:anywhere] " +
                    (active === l
                      ? "bg-blue/20 ring-1 ring-inset ring-blue"
                      : "hover:bg-white/5")
                  }
                  onClick={() => {
                    select(identity(l));
                    tell("");
                  }}
                >
                  <strong>
                    {l.name}
                    {saved.get(identity(l)) !== l ? " *" : ""}
                  </strong>
                  <span className="block text-xs text-mute">
                    {l.category} · {l.email ? "Email" : l.channel} ·{" "}
                    {due(l) ? "Due" : l.stage}
                  </span>
                </button>
              ))}
            </div>
          </section>
          {active ? (
            <section className="panel min-w-0 space-y-3 p-4 [overflow-wrap:anywhere]">
              <h2 className="text-xl font-bold">{active.name}</h2>
              <p>
                {active.category} · {active.channel} ·{" "}
                <a
                  className="text-blue-2 underline"
                  target="_blank"
                  rel="noreferrer"
                  href={contactPage(active)}
                >
                  Open {identity(active)}
                </a>
              </p>
              {restricted(active) && (
                <div className="text-xs text-mute">
                  <details className="mt-2">
                    <summary className="cursor-pointer">
                      Internal market checks · excluded from drafts
                    </summary>
                    <ul className="mt-2 list-disc space-y-2 pl-4">
                      <li>
                        <a
                          className="underline"
                          target="_blank"
                          rel="noreferrer"
                          href="https://www.asa.org.uk/type/non_broadcast/code_section/16.html"
                        >
                          Great Britain
                        </a>{" "}
                        · Check licensing, placement and creative. Avoid
                        targeting under-18s or using material with strong youth
                        appeal.
                      </li>
                      <li>
                        <a
                          className="underline"
                          target="_blank"
                          rel="noreferrer"
                          href="https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/spellag-20181138_sfs-2018-1138/"
                        >
                          Sweden
                        </a>{" "}
                        · Chapter 15 requires moderate advertising and prohibits
                        targeting people under 18.
                      </li>
                      <li>
                        <a
                          className="underline"
                          target="_blank"
                          rel="noreferrer"
                          href="https://wetten.overheid.nl/BWBR0033412/"
                        >
                          Netherlands
                        </a>{" "}
                        · Covered online ads need exclusion controls and
                        evidence that at least 95% of people reached were 24 or
                        older. Check sponsorship restrictions separately.
                      </li>
                    </ul>
                  </details>
                </div>
              )}
              {active.channel === "Affiliate" ||
              active.channel === "Creator" ? (
                <p className="text-mute">
                  Application program · paid placements unconfirmed.
                </p>
              ) : null}
              <label className="label">
                Business email · leave blank for website only
                <input
                  type="email"
                  className="input"
                  disabled={previous.stage === "Do not contact"}
                  value={active.email}
                  onChange={(e) => update({ email: e.target.value })}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="label">
                  Stage
                  <select
                    className="select"
                    disabled={previous.stage === "Do not contact"}
                    aria-label="Stage"
                    value={active.stage}
                    onChange={(e) =>
                      update({ stage: e.target.value as Lead["stage"] })
                    }
                  >
                    {options(stages)}
                  </select>
                </label>
                <label className="label">
                  Follow up on (UTC)
                  <input
                    type="date"
                    className="input"
                    value={active.followUp}
                    onChange={(e) => update({ followUp: e.target.value })}
                  />
                </label>
              </div>
              <label className="label">
                Package · resets message to standard copy
                <select
                  className="select"
                  aria-label="Prospect package"
                  value={active.placement}
                  onChange={(e) => {
                    const placement = e.target.value as Lead["placement"];
                    if (
                      confirm(
                        "Replace this draft with the standard package wording?",
                      )
                    )
                      update({
                        placement,
                        ...pitch(
                          active,
                          placement,
                          templates.Standard,
                          defaultSubject,
                          audienceVerified,
                        ),
                      });
                  }}
                >
                  {options(packages)}
                </select>
              </label>
              <label className="label">
                Subject
                <input
                  className="input"
                  value={active.subject}
                  onChange={(e) => update({ subject: e.target.value })}
                />
              </label>
              <label className="label">
                Message
                <textarea
                  className="textarea"
                  rows={13}
                  value={active.message}
                  onChange={(e) => update({ message: e.target.value })}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  className={primary}
                  disabled={!canUse(active)}
                  onClick={() => run(() => download([active]))}
                >
                  {active.email ? "Download email draft" : "Download form kit"}
                </button>
                {active.email && (
                  <button
                    className={btn}
                    disabled={!canUse(active)}
                    title="Opens your own email program with this draft filled in. Nothing is sent until you press Send there."
                    onClick={() =>
                      run(async () => {
                        const [l] = validate([active]);
                        // Same opt-out and do-not-contact checks as the other draft actions.
                        await post({ action: "check", rows: [l] });
                        window.location.href = `mailto:${l.email}?subject=${encodeURIComponent(l.subject)}&body=${encodeURIComponent(l.message)}`;
                        return "Opened in your email app. Review and send it there, then set the stage to Contacted.";
                      })
                    }
                  >
                    Open in email app
                  </button>
                )}
                <button
                  className={btn}
                  disabled={!canUse(active)}
                  onClick={() =>
                    run(async () => {
                      const [l] = validate([active]);
                      await post({ action: "check", rows: [l] });
                      await navigator.clipboard.writeText(l.message);
                      return "Copied for manual submission.";
                    })
                  }
                >
                  Copy message
                </button>
              </div>
              {canQuote ? (
                <label className="label">
                  Private quote (USD) · add to your reply manually
                  <input
                    className="input"
                    inputMode="decimal"
                    value={active.quote}
                    onChange={(e) => update({ quote: e.target.value })}
                  />
                </label>
              ) : (
                <p className="text-mute">
                  Save the Replied stage to unlock a private quote.
                </p>
              )}
              <label className="label">
                Internal notes
                <textarea
                  className="textarea"
                  rows={3}
                  value={active.notes}
                  onChange={(e) => update({ notes: e.target.value })}
                />
              </label>
              <button
                className={primary}
                disabled={previous === active}
                onClick={() => run(() => save([active]))}
              >
                Save prospect
              </button>
            </section>
          ) : (
            <p>No matches. Change the filters to see more sites.</p>
          )}
        </div>
      </fieldset>
      <p className="text-xs text-mute">
        Directory sources checked 12 December 2026; additions checked 18 December 2026; published addresses added 19 December 2026. Published addresses are not
        delivery tests or permission to send. Respect opt-outs and each
        program’s terms. Imported sites are unverified.
      </p>
    </div>
  );
}
