"use client";
import { useEffect } from "react";
import { trackSearch } from "./SiteSearch";

/** Records one aggregate site_search event for a /search page load (query text and result count only). */
export function SearchTrack({ q, results }: { q: string; results: number }) {
  useEffect(() => { trackSearch(q, results); }, [q, results]);
  return null;
}
