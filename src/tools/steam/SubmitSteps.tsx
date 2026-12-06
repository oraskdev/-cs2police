/** Official submission routes. We link to Steam; the user submits. Nothing here is automated. */
export function SubmitSteps({ steamId }: { steamId: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-line p-4">
        <h3 className="display text-base font-semibold">Option 1 — in Counter-Strike 2</h3>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[#cdd8ea] marker:text-blue-2">
          <li>During the match, or from <strong>Your Matches</strong> afterwards, open the scoreboard.</li>
          <li>Select the player’s name and choose <strong>Report</strong>.</li>
          <li>Tick the category that matches the reason in this case and submit.</li>
        </ol>
        <p className="mt-2 text-xs text-dim">In-game reports attach the match automatically, which is the most useful context for Valve.</p>
      </div>
      <div className="rounded-xl border border-line p-4">
        <h3 className="display text-base font-semibold">Option 2 — from the Steam profile</h3>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[#cdd8ea] marker:text-blue-2">
          <li>Open the player’s profile while signed in to Steam.</li>
          <li>Select the <strong>…</strong> (More) button and choose <strong>Report Player</strong>.</li>
          <li>Pick the reason, select Counter-Strike 2 where asked, add your notes and submit.</li>
        </ol>
        <a className="btn btn-ghost btn-sm mt-3" href={`https://steamcommunity.com/profiles/${steamId}`} target="_blank" rel="noopener nofollow">Open official Steam profile</a>
      </div>
    </div>
  );
}
