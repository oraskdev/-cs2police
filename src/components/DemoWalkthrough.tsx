"use client";

import { useRef, useState } from "react";

const clip = "/videos/demo-checker.mp4";

export function DemoWalkthrough({ compact = false }: { compact?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  const player = (
    <figure className="min-w-0">
      <div className="relative overflow-hidden rounded-xl border border-line-2 bg-ink">
        <video ref={video} src={clip} poster="/videos/demo-checker.webp"
          className="block aspect-video w-full" width={1280} height={720}
          aria-label="How to review a CS2 demo, illustrated with a shot through smoke"
          controls={started} playsInline preload="none"
          onError={() => setFailed(true)} />
        {!started && !failed && (
          <a href={clip} aria-label="Play the 25-second demo checker walkthrough"
            className="group absolute inset-0 rounded-xl focus-visible:outline-offset-[-4px]"
            onClick={(event) => {
              const el = video.current;
              if (!el || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              setStarted(true);
              void el.play().then(() => el.focus({ preventScroll: true })).catch(() => {
                if (el.error) setFailed(true);
              });
            }}>
            <span className="absolute left-[4.5%] top-[68%] inline-flex items-center gap-2 rounded-lg bg-blue-deep px-3 py-1.5 text-xs font-bold text-white group-hover:bg-blue group-focus-visible:bg-blue sm:px-4 sm:py-2 sm:text-sm">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d="M2 1v12l10-6z" /></svg>
              Watch · 0:25
            </span>
          </a>
        )}
      </div>
      {failed && <p role="status" className="hint mt-2">Can’t play here? <a href={clip} download className="text-blue-2 underline">Download the MP4</a> or read the example below.</p>}
      <details className="mt-2 text-sm text-mute">
        <summary className="cursor-pointer text-blue-2">Read the example review</summary>
        <p className="mt-2">Sign in, choose your .dem file and click Open when the analysis is ready. In this fictional match, expand Echo to see why 6 of 10 firearm kills were flagged. The 60% score describes those kills. It cannot establish whether Echo cheated.</p>
        <p className="mt-2">In round 8, Echo hits a headshot through smoke at 0:42.0 (tick 47872). A teammate hit Flux 1.25 seconds earlier, and Flux fired 375 milliseconds before the headshot. A callout or gunfire could explain the aim. Replay the preceding seconds from Echo’s view in CS2 and check radar, sound and patterns across rounds.</p>
      </details>
    </figure>
  );

  if (!compact) return player;
  return (
    <details className="mt-3 max-w-2xl" onToggle={(event) => {
      if (!event.currentTarget.open) video.current?.pause();
    }}>
      <summary className="cursor-pointer font-semibold text-blue-2 underline">Watch a sample demo review (25 seconds)</summary>
      <div className="mt-3">{player}</div>
    </details>
  );
}
