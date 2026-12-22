"use client";
import { useState } from "react";

export function TimingComparison() {
  const [a, setA] = useState("144");
  const [b, setB] = useState("240");
  const valid = [a,b].every(v => Number(v) >= 1 && Number(v) <= 5000 && Number.isInteger(Number(v)));
  const first = 1000 / Number(a), second = 1000 / Number(b);
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="grid grid-cols-2 gap-3">
        {["Baseline FPS", "New FPS"].map((label,i) => <label key={label} className="min-w-0 text-sm text-mute">{label}
          <input type="number" inputMode="numeric" min="1" max="5000" value={i ? b : a}
            onChange={e => (i ? setB : setA)(e.target.value)}
            className="mt-1 block w-full min-w-0 rounded-lg border border-line bg-ink px-3 py-2 text-base text-white" />
        </label>)}
      </div>
      <output aria-live="polite" className="mt-3 block text-base font-semibold text-blue-2">
        {valid ? <>{first.toFixed(2)} ms → {second.toFixed(2)} ms · {first === second ? "No change" : Math.abs(first-second).toFixed(3) + (first > second ? " ms faster" : " ms slower")} per frame</> : "Enter whole numbers between 1 and 5,000 FPS."}
      </output>
      <p className="mt-1 text-sm text-mute">Frame interval = 1,000 ÷ FPS. This estimate excludes input and display delay.</p>
    </div>
  );
}
