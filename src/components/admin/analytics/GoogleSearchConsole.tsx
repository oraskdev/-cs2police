import { getSearchConsole, type SearchRow } from "@/lib/admin/search-console";
import { Card, Empty } from "@/components/admin/ui";

const number=(v:number)=>v.toLocaleString("en-US");
function Rows({title,rows}:{title:string;rows:SearchRow[]}){
  return <section className="mt-5"><h3 className="text-base font-semibold">{title}</h3>{!rows.length?<Empty>No rows returned for this period.</Empty>:<div className="table-wrap mt-2"><table className="table"><caption className="sr-only">{title}</caption><thead><tr><th scope="col">Query or page</th><th scope="col" className="text-right">Clicks</th><th scope="col" className="text-right">Impressions</th><th scope="col" className="text-right">CTR</th><th scope="col" className="text-right">Position</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td className="max-w-xs break-all text-xs">{r.keys?.[0]??"—"}</td><td className="mono text-right">{number(r.clicks)}</td><td className="mono text-right">{number(r.impressions)}</td><td className="mono text-right">{(r.ctr*100).toFixed(2)}%</td><td className="mono text-right">{r.position.toFixed(1)}</td></tr>)}</tbody></table></div>}</section>;
}
export async function GoogleSearchConsole({start,end}:{start:string;end:string}){
  const r=await getSearchConsole(start,end);
  if(!r.ok)return <Card title="Google Search Console"><p className="badge badge-warn">Not connected or unavailable</p><p className="mt-3 text-sm text-mute">{r.message}</p><p className="mt-3 text-xs text-dim">No performance numbers are estimated. Credentials are read only on the server.</p></Card>;
  const d=r.data,t=d.total;
  return <Card title="Google Search Console — organic web search">
    <p className="badge badge-ok">Authorized · read-only</p>
    <p className="mt-2 text-sm text-mute">{d.property} · {d.start} to {d.end} · Google Pacific Time dates</p>
    <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{[["Clicks",t?number(t.clicks):"No data"],["Impressions",t?number(t.impressions):"No data"],["CTR",t?(t.ctr*100).toFixed(2)+"%":"No data"],["Average position",t?t.position.toFixed(1):"No data"]].map(([k,v])=><div key={k} className="rounded-lg border border-line p-3"><p className="text-xs text-dim">{k}</p><p className="mono mt-1 text-xl font-semibold">{v}</p></div>)}</div>
    <Rows title="Top search queries" rows={d.queries}/>
    <Rows title="Top landing pages" rows={d.pages}/>
    <Rows title="Growth opportunities — positions 11–30, at least 10 impressions" rows={d.opportunities}/>
    <p className="mt-4 text-xs text-dim">Finalized Google web-search data only, cached for 15 minutes. Google omits some anonymized or low-volume queries, so query totals can differ from property totals. Opportunity candidates are filtered from the top 1,000 returned queries. This API does not provide a complete indexed-page count. Last fetched: {r.fetchedAt}.</p>
  </Card>;
}
