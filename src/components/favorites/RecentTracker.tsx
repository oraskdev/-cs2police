"use client";
import { useEffect } from "react";
import { recordRecentTool } from "./store";

/** Remembers that this tool was opened, in this browser only (localStorage). Nothing is sent to the server. */
export function RecentTracker({ slug }: { slug: string }) {
  useEffect(() => { recordRecentTool(slug); }, [slug]);
  return null;
}
