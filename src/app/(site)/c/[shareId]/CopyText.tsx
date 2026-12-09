"use client";
import { useState } from "react";

export function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard.writeText(text).then(() => setDone(true)); }}>{done ? "Copied" : "Copy config"}</button>;
}
