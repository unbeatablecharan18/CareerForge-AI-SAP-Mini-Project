# CareerForge v2 staging checklist
For PostgreSQL and free hosting, see [Phase 1 staging](PHASE1.md). The local file storage instructions below apply only to JSON and SQLite.

This branch changes production login and scoring behaviour. Keep the current deployment separate until staging passes.

## Before deployment

1. Use Node 24. Run `npm ci`, then run `npm test`, `npm run lint` and `npm run build`.
2. Use a separate staging volume and an anonymized backup. The default database is `data/careerforge.db.json` relative to the working directory. Both supported stores require one writer. Verify the volume survives a restart. Do not rely on an ephemeral deployment filesystem.
3. Set a fresh random AUTH_SECRET via the host's secret settings. Use at least 32 random bytes encoded as hex. Rotation signs users out. Configure GEMINI_API_KEY separately. Run `npm start` over HTTPS behind the host's reverse proxy. Reserve `npm run dev` for isolated development.
4. Both built-in user IDs are disabled in production, including prior sessions. Verify a separate, individually managed administrator exists before rollout. Review historical access to shared accounts. Preserve their records privately pending review.
5. Confirm health, account creation, sign-in and sign-out. Use two test accounts to check document ownership. Complete one resume-to-interview flow and compare the saved result after restarting. Check the actual model response against a manually calculated rubric score.
6. With Gemini unavailable, submitting an answer should show a retry message without recording a grade. Keep the page open to retain the draft. Some other AI features still use fallback data. Previously saved grades are unchanged.
7. The editor accepts code for feedback. General code execution is disabled. Dashboard SQL exercises run separately in a browser worker using sample SQLite tables. Do not restore in-process execution.

## Rollout and recovery

Back up the store and verify recovery before switching traffic. Monitor errors and failed writes. If startup fails, preserve the original file, stop writes, check the mount and restore a verified copy in staging first. Avoid reverting to a public deployment with shared credentials or an in-process runner. Use maintenance mode if necessary.

## Remaining engineering work

- Move from whole-store snapshots to normalized tables before scaling to multiple writers. Each save is atomic, but multi-step API workflows can involve several saves.
- Label fallback analysis explicitly and review older scores where provider failures cannot be distinguished.
- Test real provider quotas, mobile voice input and the full interview sequence in staging.

## Optional SQLite migration

Use Node 24 with a dedicated, persistent data directory. Stop the existing writer and take a private backup. In staging, copy the original JSON file into data and set CAREERFORGE_STORE=sqlite before starting the production server. On first start the app imports the JSON into data/careerforge.sqlite. With no source file it starts empty. Verify user counts and interviews, restart, then confirm a test update persists. The SQLite snapshot becomes authoritative. The original JSON is retained unchanged. Never commit either store or any backups.

Removing the environment flag when the SQLite file exists stops startup to prevent an accidental return to stale JSON. Roll back before accepting new writes by stopping the service and restoring the prior directory from backup with the flag unset. After any new writes, preserve the current SQLite file and reconcile changes before rolling back.

## Evidence and practice

New match scores cover extracted skills confirmed in the posting. A short résumé line with an action verb earns one point, a mention earns half and missing evidence earns zero. Required skills weigh twice as much as preferred ones. These heuristics can miss synonyms or take unrelated actions as evidence. Review the excerpts. Earlier matches retain their previous score breakdown and ATS estimates. Recalculate to use the new method. Gemini can suggest exercises and questions. It cannot set the evidence score.

SQL practice runs one SELECT at a time against three local fixtures, with a six-second worker timeout. It is ungraded practice, separate from the interview. Test correct and incorrect queries, disallowed statements and retry on a mobile viewport.

## Practice studio

Open Dashboard → Practice studio. Technical, HR and managerial rounds are ungraded rehearsals. Answers stay in memory until you leave the panel. Download notes first. Camera preview uses a local video stream without recording. Microphone recognition depends on browser support and may use the browser vendor's speech service. Use HTTPS or localhost for device permissions.

The 30-day checklist uses the latest reported weaknesses and résumé gaps. Completion is stored by user and assessment in this browser. Download the checklist before changing devices. The completed interview report page exports a text file with answers and coaching. Keep these files private.

Set GEMINI_API_KEY on the server to enable model follow-ups and optionally set GEMINI_MODEL to a compatible model available to the account. If generation fails, practice uses a labeled local prompt. Graded interviews still require working model access.

### Optional code execution

Use a separate, isolated Judge0 deployment with synchronous submissions enabled. Configure JUDGE0_URL as the base HTTPS endpoint and JUDGE0_TOKEN for X-Auth-Token if required. HTTP is accepted only for a loopback proxy. Verify network isolation, resource caps, language IDs (Python 71, Java 62, C 50, C++ 54) and data retention on that service before enabling it. The service receives source and test inputs. Do not submit secrets. The API requests no network, two CPU seconds and five wall seconds per case. Runner availability is determined at submission. No runner is provisioned by this branch.

With no endpoint the editor supports drafting and downloading only. SQL practice still runs in the browser. Run npm test for simulated judge checks. In staging, verify accepted, incorrect, compilation error and timeout outcomes with the actual runner before enabling submissions for users.

## Release verification and hosting

Use Node 24 and install all locked dependencies with npm ci before building. The TypeScript server runs with tsx, so retain development dependencies at runtime. Run npm run build followed by node scripts/verify-release.mjs. The script starts the production entry point on loopback with a disposable SQLite store, verifies the built asset and login after restart, then removes its temporary data. By default no provider calls are made.

For a staging check with provider access run node scripts/verify-release.mjs --providers in the configured host environment. This sends one synthetic follow-up prompt to Gemini and one sample Python solution for three Judge0 runs. Provider usage may be billed. Missing settings or failed calls return a nonzero exit. Verify real interview grading, speech, additional languages and device permissions separately. Never commit or paste credentials into a ticket or chat.

The Dockerfile builds and tests the source before starting the Node server as the node user. Supply AUTH_SECRET through runtime secrets. Mount a writable persistent volume at /app/data owned by uid 1000, use a single replica and route HTTPS to PORT (default 3000). Use /api/health for liveness only. Keep CAREERFORGE_HOST unset for container traffic. No automatic public deployment is configured. Back up the existing data volume and stage a copy before any traffic switch.
