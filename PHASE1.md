# CareerForge staging on Render and Neon

Use the careerforge-phase1-postgres branch. Keep main and live traffic unchanged until staging passes. The existing local development and SQLite modes remain available. On Render the API requires PostgreSQL.

## Provisioning

1. Choose a dedicated empty Neon Free database. Keep the pooled connection URL in the backend DATABASE_URL secret. Use only a database dedicated to CareerForge. The server uses certificate verification for remote PostgreSQL hosts.
2. Use render.yaml from this branch as a Render Blueprint. Confirm a free web service and static site, no paid upgrades, and no AWS resources. The API generates AUTH_SECRET once. Keep it stable across deployments. Supply FRONTEND_ORIGIN as the exact HTTPS address of the static site and VITE_API_ORIGIN as the HTTPS address of the web service. Neither includes a trailing slash or /api. If assigned names change, update both origins, redeploy the API and rebuild the static site. Never put keys or connection strings in VITE variables.
3. The static site serves the landing page while sign-in connects. It sends a bearer token to the API over HTTPS. The API also serves a same-origin copy of the app for troubleshooting. Both use the same database. No scheduled wake-ups are configured. Monitor free quotas and leave paid features off.
4. Leave external AI and the remote compiler disabled until separate provider access is verified. Use synthetic records for staging. Test sign-in, document isolation and a restart. Check /api/health for process liveness and sign in again to check the database.

## Moving existing records

Stop writes and back up the authoritative store privately. For SQLite use a consistent SQLite backup including all committed writes. Keep files outside the repository. A new installation with no prior users can skip import entirely.

With Node 24 and npm ci, preview a backup using one of these commands.

    node --import tsx scripts/migrate-postgres.ts /private/careerforge.sqlite
    node --import tsx scripts/migrate-postgres.ts /private/careerforge.db.json

Set DATABASE_URL privately for an empty target. Append --apply to the appropriate command once. The import validates owner IDs, rejects duplicate accounts, and inserts all accounts inside one transaction. It refuses a nonempty target. Verify the imported count and historical interviews using a test account. Never add test accounts to the migration target before import.

To roll back before accepting public writes, stop the new service and return traffic to the unchanged previous deployment. After new writes, preserve both stores and reconcile changes before switching. No automatic reverse migration is provided.

## Tests and limits

npm test runs the integration test when TEST_DATABASE_URL identifies an empty loopback PostgreSQL database. Use a disposable database. The test writes fixtures and leaves them in that database. CI provisions its own PostgreSQL service. The release verification script always uses temporary SQLite.

PostgreSQL stores one JSONB document per account. Writes use revision checks to prevent silently overwriting a concurrent change. A 409 requires reloading and retrying. Large accounts rewrite their full document. Admin summaries currently read across accounts. Normalize high-volume history and document storage before a large rollout.
