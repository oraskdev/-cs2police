import { Fragment, type ReactNode } from "react";

/**
 * Renders team notes written in a tiny markdown-like syntax: "# " / "## " headings, "- " bullets, "1. " numbered
 * lines, **bold** and `code`. Output is built from React elements only (never dangerouslySetInnerHTML), so any
 * HTML in a note is shown as literal text.
 */
export function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[1] !== undefined ? <strong key={k++} className="text-silver">{m[1]}</strong> : <code key={k++} className="mono rounded bg-ink px-1 text-[0.9em]">{m[2]}</code>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Block = { kind: "h1" | "h2" | "p" | "ul" | "ol"; lines: string[] };

export function blocks(src: string): Block[] {
  const out: Block[] = [];
  for (const raw of src.split("\n")) {
    const line = raw.trimEnd();
    const h2 = /^##\s+(.*)$/.exec(line), h1 = /^#\s+(.*)$/.exec(line), ul = /^\s*[-*]\s+(.*)$/.exec(line), ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const last = out[out.length - 1];
    if (h2) out.push({ kind: "h2", lines: [h2[1]] });
    else if (h1) out.push({ kind: "h1", lines: [h1[1]] });
    else if (ul) { if (last?.kind === "ul") last.lines.push(ul[1]); else out.push({ kind: "ul", lines: [ul[1]] }); }
    else if (ol) { if (last?.kind === "ol") last.lines.push(ol[1]); else out.push({ kind: "ol", lines: [ol[1]] }); }
    else if (!line.trim()) out.push({ kind: "p", lines: [] });
    else if (last?.kind === "p" && last.lines.length) last.lines.push(line);
    else out.push({ kind: "p", lines: [line] });
  }
  return out.filter((b) => b.lines.length);
}

export function NoteText({ text }: { text: string }) {
  return (
    <div className="grid gap-2 break-words text-sm leading-relaxed text-[#cdd8ea]">
      {blocks(text).map((b, i) => {
        if (b.kind === "h1") return <h4 key={i} className="text-base font-bold text-silver">{inline(b.lines[0])}</h4>;
        if (b.kind === "h2") return <h5 key={i} className="text-sm font-bold text-silver">{inline(b.lines[0])}</h5>;
        if (b.kind === "ul") return <ul key={i} className="list-disc pl-5">{b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</ul>;
        if (b.kind === "ol") return <ol key={i} className="list-decimal pl-5">{b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</ol>;
        return <p key={i}>{b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>;
      })}
    </div>
  );
}
