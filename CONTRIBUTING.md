# Contributing to Jariya

1. Read `docs/PLAN.md` and the "Rules we never break" in `README.md`.
2. Work on a branch. Every change needs tests for server logic and app state.
3. Before pushing:
   - server: `npm run lint && npm run typecheck && npm test`
   - app: `dart format lib test && flutter analyze && flutter test`
   - database: `./supabase/run-tests.sh <db-url>` (see README)
4. Quran content: do not add any code path that edits, normalises, auto-corrects or
   machine-translates Quran text or its translations. Display exactly what the
   Quran Foundation API returns.
5. Privacy: do not add third-party SDKs that send data off the device (analytics, ads,
   crash reporting, social login) without an explicit decision from the foundation.
