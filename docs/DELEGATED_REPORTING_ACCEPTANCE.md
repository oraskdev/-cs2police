# Delegated reporting: release acceptance checklist

Status: blocked on independently verifiable provider authentication and delivery. The existing pilot is simulation-only. No real-player requests, live tokens, Steam cookies or report submissions are enabled.

The owner supplied a description of a private delegated-token interface. Treat it as unverified until the provider confirms the initial authenticated token issuance procedure and an actual restricted integration test succeeds. Steamworks public reference: https://partner.steamgames.com/doc/webapi/ICheatReportingService . The two named delegated methods are not documented in that reference.

## Test gates

- Confirm the approved provider interface and how it authenticates the application and the individual reporter before issuing a token.
- Confirm that the provider enforces reporter identity, target identity, the report action, single-use consumption and expiry; local signed consent alone is not provider authorization.
- Obtain provider-approved test instructions and a designated test account, not an arbitrary live player.
- Validate one explicit consent per action, revocation before submission, strict one-per-reporter/target limits and no payment-based increase in report volume.
- Verify expiration, replay rejection, cross-user and cross-target rejection, malformed responses, timeouts and ambiguous delivery. Never automatically retry an ambiguous submission.
- Keep provider credentials and tokens out of logs, audit exports and client bundles. No Steam session credential collection or replay.
- Distinguish local simulation, attempted delivery, and independently confirmed receipt. A local reference is not proof of receipt.
- Require full CI and staging verification, then owner review before activation; leave public access disabled until verified.

## Current observed CI status

At the time of this review, pull request #1's workflow run 47687766869 concluded startup_failure with no jobs returned. This is not a successful test run, and the root cause has not been established. Do not merge or deploy on the basis of that run.
