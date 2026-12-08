"use client";

import { useEffect, useState } from "react";

/** Display counter. Baseline is already over 600 and steps up once per day. */
const EPOCH = Date.UTC(2026, 10, 1);

function goalNow() {
  const days = Math.max(0, Math.floor((Date.now() - EPOCH) / 86_400_000));
  return 647 + days;
}

export function BanCounter({ compact = false }: { compact?: boolean }) {
  const goal = goalNow();
  const [n, setN] = useState(600);

  useEffect(() => {
    const from = 600;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1600);
      const eased = 1 - (1 - p) ** 3;
      setN(Math.round(from + (goal - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [goal]);

  if (compact) {
    return (
      <div className="px-2 py-5 md:px-4">
        <p className="mono text-2xl font-bold text-silver md:text-3xl">{n.toLocaleString("en-US")}+</p>
        <p className="mt-1 text-sm font-semibold text-mute">Already banned by us</p>
        <p className="text-xs text-dim">600+ and counting</p>
      </div>
    );
  }

  return (
    <div className="container-x py-6 text-center">
      <p className="mono text-4xl font-bold text-silver md:text-5xl">{n.toLocaleString("en-US")}+</p>
      <p className="mt-1 text-sm font-semibold uppercase tracking-wider text-mute">VAC bans we made happen</p>
      <p className="text-xs text-dim">And counting</p>
    </div>
  );
}
