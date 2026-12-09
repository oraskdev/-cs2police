"use client";
import { useState } from "react";
import type { FavoriteKind } from "@/lib/favorites-shared";
import { isFavorite, toggleFavorite, useFavorites } from "./store";
import { useT } from "@/i18n/client";

export function StarIcon({ filled, size = 18 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </svg>
  );
}

/**
 * Star toggle for a tool, map or tool category. `variant="icon"` is the compact form used on cards.
 * Anonymous favorites stay in this browser; signed-in favorites sync to the account.
 */
export function FavoriteButton({ kind, refId, label, variant = "full", className = "" }: { kind: FavoriteKind; refId: string; label: string; variant?: "full" | "icon"; className?: string }) {
  const { items, error } = useFavorites();
  const [busy, setBusy] = useState(false);
  const t = useT();
  const on = isFavorite(items, { kind, ref: refId });
  // Toggle buttons keep a stable name; aria-pressed carries the state.
  const aria = t("fav.aria", "Favorite {label}", { label });
  const tip = on ? t("fav.remove", "Remove {label} from favorites", { label }) : t("fav.add", "Add {label} to favorites", { label });
  const click = async () => {
    if (busy) return;
    setBusy(true);
    try { await toggleFavorite({ kind, ref: refId }); } finally { setBusy(false); }
  };
  if (variant === "icon") {
    return (
      <button type="button" onClick={click} aria-pressed={on} aria-label={aria} title={tip} data-fav={`${kind}:${refId}`}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent transition-colors hover:border-line-2 hover:bg-[rgba(66,141,255,.12)] ${on ? "text-warn" : "text-dim hover:text-silver"} ${className}`}>
        <StarIcon filled={on} />
      </button>
    );
  }
  return (
    <span className={`inline-flex flex-col items-start ${className}`}>
      <button type="button" onClick={click} aria-pressed={on} title={tip} data-fav={`${kind}:${refId}`} className={`btn btn-ghost btn-sm ${on ? "!border-[#7a5b10] !text-warn" : ""}`}>
        <StarIcon filled={on} size={16} />
        <span>{t("fav.button", "Favorite")}<span className="sr-only"> {label}</span></span>
      </button>
      {error && <span role="status" className="mt-1 text-xs text-danger">{error}</span>}
    </span>
  );
}
