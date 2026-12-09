"use client";
import Link from "next/link";
import { ACHIEVEMENTS } from "@/lib/training/achievements";
import type { RecordOutcome } from "./record";

/** One-line status after a drill is recorded. */
export function SaveNote({ outcome }: { outcome: RecordOutcome | null }) {
  if (!outcome) return null;
  const names = outcome.newAchievements.map((k) => ACHIEVEMENTS.find((a) => a.key === k)?.title ?? k);
  return (
    <p className="mt-2 text-sm text-mute" role="status" data-testid="training-save-note">
      {outcome.account === "saved" && <>Saved to your account and in this browser. </>}
      {outcome.account === "signed-out" && <>{outcome.savedLocally ? "Saved in this browser only. " : "Could not save in this browser. "}<Link href="/signin?next=/training" className="text-blue-2 underline underline-offset-2">Sign in with Steam</Link> to keep your history on every device. </>}
      {outcome.account === "rejected" && <span className="text-danger">Not saved: {outcome.message ?? "the result failed our plausibility checks."} </span>}
      {outcome.account === "error" && <span className="text-danger">{outcome.savedLocally ? "Saved in this browser, but saving to your account failed. " : "Saving failed. "}{outcome.message ?? ""} </span>}
      {names.length > 0 && <strong className="text-ok">Achievement unlocked: {names.join(", ")}. </strong>}
      <Link href="/training" className="text-blue-2 underline underline-offset-2">See your training progress</Link>.
    </p>
  );
}

/** Static link back to the hub, rendered on every Training Academy tool. */
export function AcademyLink() {
  return (
    <p className="mt-4 text-sm text-mute">
      Part of the <Link href="/training" className="text-blue-2 underline underline-offset-2">CS2Police Training Academy</Link>: daily challenges, streaks, personal bests and progress charts for every drill.
    </p>
  );
}
