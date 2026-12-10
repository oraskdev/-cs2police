import Link from "next/link";
import { CopyButton } from "@/components/client-ui";

export function SaveSite() {
  return <details className="panel p-4">
    <summary className="cursor-pointer font-semibold text-blue-2">Save CS2Police for your next session</summary>
    <div className="mt-3 space-y-2 text-sm text-mute">
      <p>Open <Link href="/favorites" className="text-blue-2 underline">your favorites</Link> to return to the tools and maps you have starred.</p>
      <p>On a computer, bookmark that page with <kbd>Ctrl+D</kbd> or <kbd>⌘D</kbd>. On iPhone, use Safari’s Share menu and choose Add Bookmark. On Android, open Chrome’s menu and tap the bookmark star.</p>
      <CopyButton value="https://cs2police.com/favorites" label="Copy favorites link" />
    </div>
  </details>;
}
