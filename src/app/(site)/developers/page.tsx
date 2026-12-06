import Link from "next/link";
import { Notice } from "@/components/ui";
import { API_KEY_MAX_PER_USER } from "@/lib/apikeys";
import { API_V1_LIMIT_PER_DAY, API_V1_LIMIT_PER_MIN, ApiError, withAttribution, type EndpointResult } from "@/lib/api-v1/core";
import { cm360Endpoint, commandEndpoint, commandsEndpoint, edpiEndpoint, sensitivityConvertEndpoint, sensitivityGamesEndpoint, steamIdEndpoint, toolsEndpoint } from "@/lib/api-v1/endpoints";
import { Snippet } from "@/components/account/WidgetsClient";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/developers";
export const revalidate = 3600;
export const metadata = docMeta({
  title: "CS2Police Developer API: Free CS2 Tools as JSON",
  description: "Free read-only JSON API for CS2 developers: SteamID conversion, sensitivity conversion, eDPI, cm/360 and console command lookup. Keys, limits and examples.",
  path: PATH,
});

// Requests are always shown against the production address.
const BASE = "https://cs2police.com/api/v1";

type Example = { status: number; body: unknown; note?: string };

/**
 * Every response on this page is produced by running the real endpoint function while the page renders,
 * so the numbers shown are exactly what the API returns. Nothing below is written by hand.
 */
async function run(fn: () => EndpointResult | Promise<EndpointResult>, shorten?: (body: Record<string, unknown>) => { body: Record<string, unknown>; note: string }): Promise<Example> {
  try {
    const body = withAttribution(await fn()) as Record<string, unknown>;
    if (shorten) { const s = shorten(body); return { status: 200, body: s.body, note: s.note }; }
    return { status: 200, body };
  } catch (e) {
    if (e instanceof ApiError) return { status: e.status, body: { error: { code: e.code, message: e.message } } };
    throw e;
  }
}

const q = (s: string) => new URLSearchParams(s);

type Doc = { id: string; method: string; path: string; what: string; params: [string, string, string][]; request: string; example: Example; errors?: string };

function Endpoint({ d }: { d: Doc }) {
  return (
    <section aria-labelledby={`ep-${d.id}`} className="panel min-w-0 p-4 sm:p-5">
      <h3 id={`ep-${d.id}`} className="mono break-all text-base font-bold text-silver"><span className="badge badge-blue mr-2 align-middle">{d.method}</span>{d.path}</h3>
      <p className="mt-2 text-sm text-[#cdd8ea]">{d.what}</p>
      {d.params.length > 0 && (
        <div className="table-wrap mt-3">
          <table className="table">
            <caption className="sr-only">Parameters of {d.path}</caption>
            <thead><tr><th scope="col">Parameter</th><th scope="col">Required</th><th scope="col">Meaning</th></tr></thead>
            <tbody>{d.params.map(([name, req, text]) => <tr key={name}><td className="mono whitespace-nowrap">{name}</td><td className="whitespace-nowrap">{req}</td><td className="min-w-[14rem]">{text}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <div className="mt-3 grid min-w-0 gap-3">
        <Snippet label="Example request" code={`curl -H "Authorization: Bearer $CS2POLICE_KEY" \\\n  "${BASE}${d.request}"`} />
        <Snippet label={`Response (HTTP ${d.example.status})`} code={JSON.stringify(d.example.body, null, 2)} />
        {d.example.note && <p className="hint !mt-0">{d.example.note}</p>}
        {d.errors && <p className="text-sm text-mute">{d.errors}</p>}
      </div>
    </section>
  );
}

export default async function Page() {
  const docs: Doc[] = [
    {
      id: "tools", method: "GET", path: "/api/v1/tools", what: "Every live CS2Police tool with its page address and whether it can be embedded as a widget.", params: [],
      request: "/tools",
      example: await run(toolsEndpoint, (b) => {
        const all = b.tools as unknown[];
        return { body: { ...b, tools: all.slice(0, 2) }, note: `Shortened for this page: the first 2 of ${all.length} tools are shown. The real response lists all of them.` };
      }),
    },
    {
      id: "steamid", method: "GET", path: "/api/v1/steamid", what: "Converts one SteamID between formats. This is arithmetic only: no request is sent to Steam, no profile or ban data is returned, and the result does not confirm that the account exists.",
      params: [["input", "yes", "SteamID64, SteamID2 (STEAM_1:0:…), SteamID3 ([U:1:…]) or a steamcommunity.com/profiles/… link. Custom URL names are not accepted because resolving them needs a Steam lookup."]],
      request: "/steamid?input=76561198000100001",
      example: await run(() => steamIdEndpoint(q("input=76561198000100001"))),
      errors: "400 invalid_parameter for anything that is not a SteamID; 422 vanity_not_supported for a custom URL name.",
    },
    {
      id: "games", method: "GET", path: "/api/v1/sensitivity/games", what: "The games the sensitivity converter supports, with the accepted range of each game’s own setting.", params: [],
      request: "/sensitivity/games",
      example: await run(sensitivityGamesEndpoint, (b) => {
        const all = b.games as unknown[];
        return { body: { ...b, games: all.slice(0, 2) }, note: `Shortened for this page: the first 2 of ${all.length} games are shown.` };
      }),
    },
    {
      id: "convert", method: "GET", path: "/api/v1/sensitivity/convert", what: "Converts a hipfire mouse sensitivity from one game to another so that the same hand movement turns the view the same amount.",
      params: [["from", "yes", "Source game id, from /sensitivity/games."], ["to", "yes", "Target game id."], ["sens", "yes", "Sensitivity in the source game, inside that game’s range."], ["dpi", "no", "Mouse DPI (50 to 64000). Adds cm/360 and the drift caused by rounding to the target game’s menu precision."]],
      request: "/sensitivity/convert?from=valorant&to=cs2&sens=0.4&dpi=800",
      example: await run(() => sensitivityConvertEndpoint(q("from=valorant&to=cs2&sens=0.4&dpi=800"))),
    },
    {
      id: "edpi", method: "GET", path: "/api/v1/edpi", what: "Effective DPI for a CS2 sensitivity.",
      params: [["dpi", "yes", "Mouse DPI, 50 to 64000."], ["sens", "yes", "CS2 sensitivity, above 0 and at most 100."]],
      request: "/edpi?dpi=800&sens=1.5",
      example: await run(() => edpiEndpoint(q("dpi=800&sens=1.5"))),
    },
    {
      id: "cm360", method: "GET", path: "/api/v1/cm360", what: "Mouse travel for a full 360° turn in CS2, in centimetres and inches.",
      params: [["dpi", "yes", "Mouse DPI, 50 to 64000."], ["sens", "yes", "CS2 sensitivity, above 0 and at most 100."], ["yaw", "no", "m_yaw, above 0 and at most 1. Defaults to the CS2 default, 0.022."]],
      request: "/cm360?dpi=800&sens=1.5",
      example: await run(() => cm360Endpoint(q("dpi=800&sens=1.5"))),
    },
    {
      id: "commands", method: "GET", path: "/api/v1/commands", what: "Searches the CS2 console command reference. Results are ordered by relevance; with no query, commands come back in reference order.",
      params: [["q", "no", "Search text, up to 100 characters. Matches command names and summaries."], ["limit", "no", "1 to 50. Defaults to 20."], ["category", "no", "Restrict to one category id, for example crosshair or mouse-input."]],
      request: "/commands?q=crosshair%20gap&limit=2",
      example: await run(() => commandsEndpoint(q("q=crosshair%20gap&limit=2"))),
    },
    {
      id: "command", method: "GET", path: "/api/v1/commands/{name}", what: "One console command by its exact name (or its page slug): syntax, default, range, examples, related commands and sources. The longer written explanation stays on the command’s page, linked in url.",
      params: [["name", "yes", "Path segment. Console name such as cl_crosshair_gap; URL-encode a leading plus sign (%2Bjump)."]],
      request: "/commands/cl_crosshair_gap",
      example: await run(() => commandEndpoint(q(""), { name: "cl_crosshair_gap" })),
      errors: "404 not_found when the command is not in the reference.",
    },
  ];
  const validation = await run(() => edpiEndpoint(q("dpi=800&sens=abc")));

  return (
    <DocPage path={PATH} crumb="Developer API" eyebrow="For developers" h1="CS2Police developer API" wide
      lead={<p>A small, free, read-only JSON API for people building CS2 sites, bots and overlays. It exposes the same calculations and reference data as the tools on this site. It does not expose Steam profiles, ban records, inventories, cases or any user data.</p>}>
      <div className="grid min-w-0 gap-10">
        <section aria-labelledby="dv-start" className="min-w-0 max-w-3xl">
          <h2 id="dv-start" className="text-2xl font-bold">Getting a key</h2>
          <div className="prose-cs">
            <ol>
              <li>Sign in with Steam. Sign-in happens on Steam’s own page; we never see your Steam password.</li>
              <li>Open <Link href="/dashboard?tab=api" rel="nofollow">Dashboard → API keys</Link> and create a key. You can have {API_KEY_MAX_PER_USER} active keys.</li>
              <li>Copy the key when it is shown. It starts with <code>cs2p_</code> and is displayed once: we store only a one-way hash of it.</li>
            </ol>
          </div>
          <Link className="btn btn-primary mt-2 !whitespace-normal !py-2 text-center !leading-snug" href="/dashboard?tab=api" rel="nofollow">Create an API key</Link>
        </section>

        <section aria-labelledby="dv-auth" className="min-w-0">
          <h2 id="dv-auth" className="text-2xl font-bold">Authentication</h2>
          <p className="mt-2 max-w-3xl text-[#cdd8ea]">Send the key in the <code className="mono text-[#cfe1ff]">Authorization</code> header of every request. Keys are not accepted in the query string, and cookies are ignored. The base address is <code className="mono break-all text-[#cfe1ff]">{BASE}</code>.</p>
          <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
            <Snippet label="curl" code={`curl -H "Authorization: Bearer $CS2POLICE_KEY" \\\n  "${BASE}/edpi?dpi=800&sens=1.5"`} />
            <Snippet label="JavaScript (server side)" code={`const res = await fetch("${BASE}/edpi?dpi=800&sens=1.5", {\n  headers: { Authorization: \`Bearer \${process.env.CS2POLICE_KEY}\` },\n});\nconst data = await res.json();`} />
          </div>
          <ul className="mt-4 grid max-w-3xl gap-1.5 text-sm text-mute">
            <li>• All endpoints are <code className="mono text-[#cfe1ff]">GET</code> and answer with JSON. Cross-origin requests are allowed (<code className="mono text-[#cfe1ff]">Access-Control-Allow-Origin: *</code>).</li>
            <li>• A key used in browser code is visible to every visitor of that page. Prefer calling the API from your server.</li>
            <li>• Revoke a key in the dashboard at any time; it stops working immediately.</li>
          </ul>
        </section>

        <section aria-labelledby="dv-limits" className="min-w-0 max-w-3xl">
          <h2 id="dv-limits" className="text-2xl font-bold">Limits and errors</h2>
          <div className="prose-cs">
            <ul>
              <li><strong>{API_V1_LIMIT_PER_MIN} requests per minute</strong> and <strong>{API_V1_LIMIT_PER_DAY.toLocaleString("en-US")} requests per day</strong> (UTC) for each key.</li>
              <li>Every authenticated response carries <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code> and <code>X-RateLimit-Reset</code> (Unix time) for the minute window, plus <code>X-RateLimit-Limit-Day</code> and <code>X-RateLimit-Remaining-Day</code>.</li>
              <li>Over a limit the API answers <code>429</code> with a <code>Retry-After</code> header in seconds.</li>
              <li>Errors always look the same: an <code>error</code> object with a stable <code>code</code> and a readable <code>message</code>.</li>
            </ul>
            <table>
              <thead><tr><th>Status</th><th>Code</th><th>When</th></tr></thead>
              <tbody>
                <tr><td>400</td><td><code>missing_parameter</code>, <code>invalid_parameter</code></td><td>A query parameter is absent or not acceptable.</td></tr>
                <tr><td>401</td><td><code>missing_key</code>, <code>invalid_key</code>, <code>revoked_key</code></td><td>No key, a malformed or unknown key, or a revoked key.</td></tr>
                <tr><td>403</td><td><code>account_inactive</code></td><td>The account that owns the key is suspended or deleted.</td></tr>
                <tr><td>404</td><td><code>not_found</code></td><td>The requested command does not exist.</td></tr>
                <tr><td>422</td><td><code>vanity_not_supported</code></td><td>A custom profile URL was sent to the SteamID converter.</td></tr>
                <tr><td>429</td><td><code>rate_limited</code>, <code>daily_limit</code></td><td>Per-minute or per-day limit reached.</td></tr>
                <tr><td>500</td><td><code>internal</code></td><td>Something failed on our side.</td></tr>
              </tbody>
            </table>
          </div>
          <div className="mt-2"><Snippet label={`Example error (HTTP ${validation.status}) for /edpi?dpi=800&sens=abc`} code={JSON.stringify(validation.body, null, 2)} /></div>
        </section>

        <section aria-labelledby="dv-endpoints" className="min-w-0">
          <h2 id="dv-endpoints" className="text-2xl font-bold">Endpoints</h2>
          <p className="mt-2 max-w-3xl text-[#cdd8ea]">Each response below was generated by the live endpoint code when this page was built, so the values are exactly what you will receive. Every response includes an <code className="mono text-[#cfe1ff]">attribution</code> string and a <code className="mono text-[#cfe1ff]">url</code> pointing at the matching page on CS2Police.</p>
          <div className="mt-5 grid min-w-0 gap-4">{docs.map((d) => <Endpoint key={d.id} d={d} />)}</div>
        </section>

        <section aria-labelledby="dv-terms" className="min-w-0 max-w-3xl">
          <h2 id="dv-terms" className="text-2xl font-bold">Attribution and fair use</h2>
          <div className="prose-cs">
            <ul>
              <li><strong>Attribution is required.</strong> Where you show results from this API, show the text “Data and tools by CS2Police.com” with a normal, followable link to the <code>url</code> from the response or to cs2police.com. Do not hide the link.</li>
              <li><strong>It is free</strong> for personal, community and commercial projects. There is no paid tier and no uptime guarantee.</li>
              <li><strong>Stay within the limits.</strong> Do not create several accounts or keys to get around them. If you need more, <Link href="/contact">tell us what you are building</Link>.</li>
              <li><strong>Do not present it as official.</strong> CS2Police is independent and not affiliated with Valve or Steam. Results are for information only; see the <Link href="/disclaimer">disclaimer</Link>.</li>
              <li><strong>No cheating or harassment tools.</strong> The <Link href="/acceptable-use">acceptable use policy</Link> applies. We can revoke a key that is abused.</li>
              <li><strong>Cache sensibly.</strong> Conversions are pure maths and the command reference changes only when the game does, so cached results stay valid for a long time.</li>
            </ul>
            <h2>Versioning and changelog</h2>
            <ul>
              <li>The version is in the path (<code>/api/v1</code>). Within v1 we only add: new endpoints and new fields. Existing fields keep their names, types and meaning. Write clients that ignore fields they do not know.</li>
              <li>A breaking change would ship as <code>/api/v2</code>, with v1 kept running for a period announced on this page.</li>
              <li><strong>2026-12-06, v1:</strong> first release. Endpoints: tools, steamid, sensitivity/games, sensitivity/convert, edpi, cm360, commands, commands/{"{name}"}.</li>
            </ul>
            <h2>What is not in the API</h2>
            <p>Steam profile and ban lookups, inventories, cases, watchlists and anything else connected to a person are deliberately left out and will not be added. To show a tool on your site without writing code, use a <Link href="/widgets">widget</Link>.</p>
          </div>
          <div className="mt-6"><Notice title="Found a wrong value?">Tell us through the <Link className="underline" href="/contact">contact form</Link> with the request you sent. Each tool page lists the formula and sources behind its numbers.</Notice></div>
        </section>
      </div>
    </DocPage>
  );
}
