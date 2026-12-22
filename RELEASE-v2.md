# CareerForge v2 staging checklist

This branch changes production login and scoring behaviour. Keep the current deployment separate until staging passes.

## Before deployment

1. Use Node 24. Install dependencies, then run `npm test`, `npm run lint` and `npm run build`.
2. Use a separate staging volume and an anonymized backup. The active database is `data/careerforge.db.json` relative to the working directory. The server uses local JSON, so run only one writer. Verify the volume survives a restart. Do not rely on an ephemeral deployment filesystem.
3. Set a fresh random AUTH_SECRET via the host's secret settings. Use at least 32 random bytes encoded as hex. Rotation signs users out. Configure GEMINI_API_KEY separately. Run `npm start` over HTTPS behind the host's reverse proxy. Reserve `npm run dev` for isolated development.
4. Both built-in user IDs are disabled in production, including prior sessions. Verify a separate, individually managed administrator exists before rollout. Review historical access to shared accounts. Preserve their records privately pending review.
5. Confirm health, account creation, sign-in and sign-out. Use two test accounts to check document ownership. Complete one resume-to-interview flow and compare the saved result after restarting. Check the actual model response against a manually calculated rubric score.
6. With Gemini unavailable, submitting an answer should show a retry message without recording a grade. Keep the page open to retain the draft. Some other AI features still use fallback data. Previously saved grades are unchanged.
7. The editor accepts code for feedback. Execution is disabled pending a separate isolated runner. Do not restore in-process execution.

## Rollout and recovery

Back up the store and verify recovery before switching traffic. Monitor errors and failed writes. If startup fails, preserve the original file, stop writes, check the mount and restore a verified copy in staging first. Avoid reverting to a public deployment with shared credentials or an in-process runner. Use maintenance mode if necessary.

## Remaining engineering work

- Replace JSON persistence with transactional storage and a tested migration. A failed write can still leave an in-memory change until restart.
- Label fallback analysis explicitly and review older scores where provider failures cannot be distinguished.
- Test real provider quotas, mobile voice input and the full interview sequence in staging.
