# Reporting authorization sandbox

This branch provides an isolated super-admin-only simulation. It is NOT a live Valve reporting integration.

## How to test on a non-production deployment

1. Apply the additive Prisma migration and regenerate the client. Run CI before deploying.
2. Set REPORTING_PILOT_ENABLED=1 only on an isolated test deployment. Unset it to disable both API and page.
3. Log in as the protected super-admin, enroll TOTP and complete fresh verification.
4. Open /admin/reporting-pilot. Select one of the three synthetic fixtures and give explicit test consent.
5. Issue consent, revoke it or simulate consumption once. Verify a second consumption is denied. Wait five minutes and verify expiry on an unused fixture.
6. Inspect reporting_pilot.* events in the existing append-only admin audit log.

The numeric IDs in fixtures are synthetic test inputs; they are never looked up or transmitted. The signed record is local HMAC-based evidence, not a Steam credential. The database transaction serializes issue/revoke/consume per owner and fixture, rejects reuse and retains audit history. Consumed fixtures cannot be reissued. No external provider call, public report, Steam cookie collection, payment, or change to a real player's case is implemented.

## Release status

Unit and integration test source is included. These tests have not been executed by the branch author. The migration, typecheck, lint, build and full suite must pass in CI before any merge. Verify owner-only access, fresh MFA, disabled-flag behavior and no network transmission in a staging environment.

Actual Valve delivery remains a separate dependency: a documented and supported provider connection and genuine provider-side verification are required. Local simulation receipts are never evidence that Valve received a report. Production remains unchanged.
