"use client";
import Link from "next/link";
import { memo, useDeferredValue, useEffect, useId, useMemo, useCallback, useRef, useState } from "react";
import { track } from "@/components/client-ui";
import type { CommandSearchItem } from "@/content/commands/search";
import type { CommandCategory } from "@/content/commands/types";
import { buildView, countLabel, type CategoryOption } from "./commandSearch.logic";
import { COMMAND_INDEX, COMMAND_INDEX_CATEGORIES } from "./command-index.generated";
import { useLocale, useT } from "@/i18n/client";

type Props = {
  items: CommandSearchItem[];
  categories: CategoryOption[];
  /** Group by category under headings while the search box is empty (used on /commands). */
  grouped?: boolean;
  /** Fire one usage event for this tool slug when the visitor searches or copies. */
  trackSlug?: string;
};

function CopyName({ name, onCopy }: { name: string; onCopy?: () => void }) {
  const [done, setDone] = useState(false);
  const t = useT();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm w-full shrink-0 sm:w-auto"
      aria-label={t("cmd.copyAria", "Copy {name} to the clipboard", { name })}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(name);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
          onCopy?.();
        } catch {}
      }}
    >
      <span aria-live="polite">{done ? t("common.copied", "Copied") : t("common.copy", "Copy")}</span>
    </button>
  );
}

const Row = memo(function Row({ c, onCopy }: { c: CommandSearchItem; onCopy?: () => void }) {
  const t = useT();
  const en = useLocale() === "en";
  return (
    <li className="flex min-w-0 flex-col gap-3 border-b border-line px-4 py-3.5 last:border-0 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <Link href={`/commands/${c.slug}`} prefetch={false} className="mono min-w-0 break-all text-[.98rem] font-semibold text-blue-2 underline decoration-[rgba(107,166,255,.4)] underline-offset-4 hover:decoration-current">
            {c.name}
          </Link>
          <span className="badge">{c.type === "cvar" ? t("cmd.setting", "Setting") : t("cmd.command", "Command")}</span>
          {c.requiresCheats && <span className="badge badge-warn">sv_cheats 1</span>}
        </div>
        <p className="mt-1.5 break-words text-sm leading-relaxed text-mute" lang={en ? undefined : "en"}>{c.summary}</p>
        {c.defaultValue !== undefined && (
          <p className="mt-1.5 text-xs text-dim">
            {t("cmd.default", "Default:")} <span className="mono break-all text-silver">{c.defaultValue}</span>
          </p>
        )}
      </div>
      <CopyName name={c.name} onCopy={onCopy} />
    </li>
  );
});

/** Client-side search and category filter over a fully server-rendered list of commands. */
export function CommandSearchUI({ items, categories, grouped = false, trackSlug }: Props) {
  const uid = useId();
  const t = useT();
  const en = useLocale() === "en";
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<CommandCategory | "all">("all");
  const tracked = useRef(false);

  const deferredQuery = useDeferredValue(q);
  const { results, groups } = useMemo(() => buildView(items, categories, deferredQuery, cat, grouped), [items, categories, deferredQuery, cat, grouped]);

  const fire = useCallback(() => {
    if (!trackSlug || tracked.current) return;
    tracked.current = true;
    track("tool_complete", trackSlug);
  }, [trackSlug]);

  // Count a search as a completed use once the visitor has paused on a query that returned results.
  useEffect(() => {
    if (!trackSlug || tracked.current || q !== deferredQuery || q.trim().length < 2 || results.length === 0) return;
    const t = setTimeout(fire, 900);
    return () => clearTimeout(t);
  }, [q, deferredQuery, results.length, trackSlug, fire]);

  return (
    <div className="min-w-0">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
        <div className="min-w-0">
          <label className="label" htmlFor={`${uid}-q`}>{t("cmd.search", "Search commands")}</label>
          <input
            id={`${uid}-q`}
            type="search"
            className="input"
            placeholder={t("cmd.placeholder", "e.g. crosshair gap, radar, fps, noclip")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby={`${uid}-count`}
          />
        </div>
        <div className="min-w-0">
          <label className="label" htmlFor={`${uid}-cat`}>{t("cmd.category", "Category")}</label>
          <select id={`${uid}-cat`} className="select" value={cat} onChange={(e) => setCat(e.target.value as CommandCategory | "all")}>
            <option value="all">{t("cmd.allCategories", "All categories")}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{t(`cmd.cat.${c.id}`, c.label)}</option>)}
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p id={`${uid}-count`} className="text-sm text-dim" aria-live="polite">{en ? countLabel(results.length, items.length) : results.length === items.length ? t("cmd.count", "Commands: {total}", { total: items.length }) : t("cmd.countOf", "{shown} of {total} commands", { shown: results.length, total: items.length })}</p>
        {(q !== "" || cat !== "all") && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setQ(""); setCat("all"); }}>{t("cmd.clear", "Clear filters")}</button>
        )}
      </div>

      {results.length === 0 && (
        <p className="mt-6 text-mute" role="status">
          {t("cmd.none", "No commands match that search. Many CS:GO commands were removed or renamed in CS2, so an old name may simply not exist any more. Try a broader word such as “crosshair”, “radar” or “bot”.")}
        </p>
      )}

      {groups
        ? groups.map((g) => (
            <section key={g.category.id} id={g.category.id} className="mt-8 scroll-mt-24" aria-labelledby={`${uid}-h-${g.category.id}`}>
              <h2 id={`${uid}-h-${g.category.id}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xl font-bold">
                {t(`cmd.cat.${g.category.id}`, g.category.label)}
                <span className="mono text-sm font-normal text-dim">{g.items.length}</span>
              </h2>
              <ul className="panel mt-3 min-w-0 overflow-hidden">{g.items.map((c) => <Row key={c.slug} c={c} onCopy={fire} />)}</ul>
            </section>
          ))
        : results.length > 0 && <ul className="panel mt-4 min-w-0 overflow-hidden">{results.map((c) => <Row key={c.slug} c={c} onCopy={fire} />)}</ul>}
    </div>
  );
}

/** Tool entry point for /cs2-console-commands: the same search UI over the built-in index. */
export default function CommandSearchTool() {
  const t = useT();
  const en = useLocale() === "en";
  return (
    <div className="min-w-0">
      <CommandSearchUI items={COMMAND_INDEX} categories={COMMAND_INDEX_CATEGORIES} trackSlug="cs2-console-commands" />
      {en ? (
        <p className="mt-5 text-sm text-mute">
          Prefer to browse? The{" "}
          <Link href="/commands" className="text-blue-2 underline underline-offset-4">full CS2 console command list</Link>{" "}
          groups every command by category, and each command has its own page with values, examples and sources.
        </p>
      ) : (
        <p className="mt-5 text-sm text-mute">
          {t("cmd.browse", "Command descriptions are in English. Prefer to browse? Open the full CS2 console command list, grouped by category:")}{" "}
          <Link href="/commands" hrefLang="en" className="text-blue-2 underline underline-offset-4">/commands</Link>
        </p>
      )}
    </div>
  );
}
