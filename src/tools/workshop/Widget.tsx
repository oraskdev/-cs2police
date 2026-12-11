"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useLocale, useT } from "@/i18n/client";
import { track } from "@/components/client-ui";
import { calculate, type WorkshopField } from "./logic";

export function WorkshopWidget({ slug, fields, result, reward }: {
  slug: string; fields: WorkshopField[]; result: string; reward: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const [entries, setEntries] = useState(() => fields.map((field) => String(field.initial)));
  const tracked = useRef(false);
  const value = calculate(slug, fields, entries);
  const label = (english: string) => t("workshop." + english, english);
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  return <div data-workshop={slug} className="grid min-w-0 grid-cols-1 gap-5">
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f, i) => <label key={f.label} className="grid gap-1.5 font-medium text-silver">
        {label(f.label)}
        <input className="input min-w-0" type="number" min={f.min} max={f.max} step={f.integer ? 1 : "any"} value={entries[i]}
          onBlur={() => {
            if (!tracked.current && value !== null && entries.some((entry, n) => Number(entry) !== fields[n].initial)) {
              track("tool_complete", slug);
              tracked.current = true;
            }
          }}
          onChange={(event) => setEntries(entries.map((v, index) => index === i ? event.target.value : v))} />
      </label>)}
    </div>
    <div className="rounded-xl border border-line bg-ink p-4">
      <div className="text-sm text-mute">{label(result)}</div>
      <output aria-live="polite" className="mt-1 block break-words font-mono text-lg text-silver">
        {value === null ? label("Check the values and their allowed ranges.") :
          typeof value === "number" ? format.format(value) : <bdi dir="ltr">{value}</bdi>}
      </output>
    </div>
    {reward && <Link className="btn btn-primary w-fit max-w-full !whitespace-normal py-2 text-center leading-snug" href="/supporter#skin-credit" hrefLang="en">
      {label("View skin reward details")}{locale !== "en" && " (EN)"}
    </Link>}
  </div>;
}
