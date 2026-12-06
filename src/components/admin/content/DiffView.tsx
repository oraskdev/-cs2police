import { lineDiff } from "@/lib/admin/content";

/** Accessible line diff: each changed line carries a text marker (+ / −) and a screen-reader label, not just colour. */
export function DiffView({ label, before, after }: { label: string; before: string; after: string }) {
  const lines = lineDiff(before, after);
  const added = lines.filter((l) => l.op === "add").length, removed = lines.filter((l) => l.op === "del").length;
  if (!added && !removed) return <p className="text-sm text-mute">{label}: no changes.</p>;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-sm text-mute">{label}: <span className="text-ok">{added} line{added === 1 ? "" : "s"} added</span>, <span className="text-danger">{removed} removed</span></figcaption>
      <ol className="mono max-h-[28rem] overflow-auto rounded-xl border border-line bg-ink text-xs" aria-label={`${label} — line diff`}>
        {lines.map((l, i) => (
          <li key={i} className={`flex gap-2 whitespace-pre-wrap break-words px-2 py-0.5 ${l.op === "add" ? "bg-[rgba(74,222,128,.1)] text-[#bbf7d0]" : l.op === "del" ? "bg-[rgba(255,107,107,.1)] text-[#ffd4d4]" : "text-mute"}`}>
            <span aria-hidden="true" className="w-3 shrink-0 select-none font-bold">{l.op === "add" ? "+" : l.op === "del" ? "−" : " "}</span>
            <span className="sr-only">{l.op === "add" ? "Added: " : l.op === "del" ? "Removed: " : "Unchanged: "}</span>
            <span className="min-w-0">{l.text || " "}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
