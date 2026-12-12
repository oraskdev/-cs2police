<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Public SEO on every release

- Preserve working URLs. Register new public canonical routes in `src/lib/sitemap.ts`, link them from a public page and include the source revision for data-driven content. Exclude private, noncanonical, unreviewed and noindex pages. Give new route families a crawl test or document why they are conditional.
- Keep names, descriptions, links and key content in server HTML. Derive counts from the visible catalog. Keep the stable favicon, metadata, structured data, locale review status and robots policy consistent. Never assign a new modification date just because a build ran.
- Run `npm run build` and the CI SEO crawl. Check live URLs, the relevant sitemap, search discovery receipts and audit results after deployment. The worker handles IndexNow and Google sitemap submissions. Avoid duplicate requests and distinguish accepted notifications from actual indexing.
