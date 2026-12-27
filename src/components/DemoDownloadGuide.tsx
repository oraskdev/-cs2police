/** Shared by the public checker and the private file picker. */
export function DemoDownloadGuide() {
  return <section id="download-demo" aria-labelledby="demo-download-title" className="panel my-6 scroll-mt-24 p-5 sm:p-7">
    <h2 id="demo-download-title" className="text-xl font-bold">How to download a CS2 demo and find the file</h2>
    <p className="mt-2 text-mute">A demo is the replay file for a match you played. Use the computer where you installed CS2.</p>
    <ol className="mt-5 grid gap-5 sm:grid-cols-2">
      <li><h3 className="font-semibold">1. Find your match in CS2</h3>
        <p className="mt-1 text-mute">Open <strong>Watch → Your Matches</strong> from the main menu. Use the map, date and final score to pick the right match.</p></li>
      <li><h3 className="font-semibold">2. Download the replay</h3>
        <p className="mt-1 text-mute">Select <strong>Download</strong>. Wait for the progress bar to finish and check that the match appears under <strong>Downloaded</strong>. You can skip this step if it’s already there.</p></li>
      <li><h3 className="font-semibold">3. Open the replay folder</h3>
        <p className="mt-1 text-mute">In the Steam desktop app, go to <strong>Library</strong>. Right-click <strong>Counter-Strike 2</strong> and choose <strong>Manage → Browse local files</strong>. Open these folders in order, even if the game is on a different drive.</p>
        <code className="mt-2 block rounded-lg bg-ink-2 p-3 text-blue-2">game → csgo → replays</code></li>
      <li><h3 className="font-semibold">4. Choose the match file</h3>
        <p className="mt-1 text-mute">Sort by <strong>Date modified</strong> to find the file you just downloaded. In the CS2Police upload box, select the <strong>.dem</strong> file. On Windows, copy the folder path from File Explorer’s address bar and paste it into the file picker to jump there.</p></li>
    </ol>
    <details className="mt-5 border-t border-line pt-4">
      <summary className="cursor-pointer font-semibold">No download button, empty folder or wrong file?</summary>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-mute">
        <li>For a match that just ended, try again later. Older replays can expire. If you played on a third-party service, check its match page for a replay download and look in your browser’s Downloads folder.</li>
        <li>If the folder is empty, confirm the download finished on this computer. You can also search the CS2 installation folder for <code>*.dem</code>.</li>
        <li>Use the replay itself. A <code>.dem.info</code> file, video clip or match sharing code won’t work. You can upload <code>.dem.gz</code> and <code>.dem.bz2</code> directly. Extract a ZIP archive first.</li>
      </ul>
    </details>
  </section>;
}
