# Reporting authorization preparation

This branch adds a server-side signed local consent primitive and unit-test source. It does not add a live reporting provider, a UI, a durable nonce consumption ledger, or production submission.

The consent evidence binds a verified reporting identity, case ID, target SteamID, reason, policy version, random nonce and five-minute validity period. The caller must authenticate the reporting user and check case ownership before issuing it. Signature verification is not single-use enforcement; a future integration must use an atomic durable claim with one report per reporter/target, expiry and revocation checks, and audit records. Never represent local consent as a Steam permission or successful provider receipt.

Provider activation requires an authorized, documented limited-purpose integration, credentials configured on the server, provider-specific validation and testing. No Steam session cookies, passwords or bot accounts. No live external reports in tests. Do not enable a live provider or merge on the basis of an unverified approval claim. Existing reporting workflows remain unchanged.

Before release: run unit tests, typecheck, lint, build, integration and e2e tests; integrate the authenticated consent UI and atomic nonce/target ledger; verify admin controls and provider receipts; review privacy and retention. The new tests have been authored but have not been executed by this branch author.
