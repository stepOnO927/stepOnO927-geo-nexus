# GEO//ARENA Backend

The hosted geo-nexus project is already seeded. The new tables live in the private `gn_arena` schema, separate from the legacy quiz-duel tables.

## Install on a new database

1. Execute `supabase/arena_v2.sql` (195 countries/capitals included). Do not expose `gn_arena` as a PostgREST schema. The browser uses only `public.gn_arena_action`; all writes and reads of private match state pass a high-entropy device capability whose SHA-256 is checked server-side. Public ranking reads intentionally contain only consented data.
2. Deploy `supabase/functions/arena-photo-import/index.ts` as `arena-photo-import`, with JWT verification enabled. Configure a strong `ARENA_IMPORT_SECRET` secret through the Supabase dashboard. Invoke only as an operator using the service-role authorization header and `x-arena-import-token`; never put these in the website or GitHub. The function uses the existing service-role environment internally to call the insert-only import RPC.
3. POST JSON `{"mode":"scenic","source":0,"pages":8}` and continue using the returned `cursor` in the next request until the category is exhausted or the target count is met. Try subsequent source indices for coverage. For street use `mode:"street"`. Do not make a large number of simultaneous Commons requests. Each request checks coordinates, image size/type, eligible CC BY/BY-SA/CC0/PD license, source and attribution, and unique SHA-1. Photos use external Wikimedia thumbnail URLs; list and source links display on reveal.
4. Verify `select mode,count(*),count(distinct sha1) from gn_arena.locations group by mode;`. Scenic must contain at least 1000, street at least 50; unavailable modes are explicitly disabled. The initial hosted import verified 1068 scenic, 202 street and 195 capitals; zero missing attribution/license/coordinate fields. The ephemeral admin seed credential was revoked by redeploying without its hash.
5. Run `tests/arena_db.sql` using an admin SQL connection, with a fully seeded dataset. It creates a private transaction of test rooms and rolls back; no fake scores remain. The isolated browser integration test still mocks RPCs; the separate live acceptance below uses real casual private rooms.

## Server behavior

- Row-level locks serialize room changes; clock timestamps are taken after the lock. Each player can submit one guess per round. Server computes great-circle distance and integer exponential points. First submitted guess changes the deadline to the earlier of its existing deadline or 15 seconds after the submission. In 2v2 the first individual locks the shared clock for all unconfirmed players.
- The server reveals the target and other picks only when every active member locks or the deadline expires. Missing guesses earn 0. Room progression occurs on polls/requests, not a background scheduler. A disconnected browser can resume using its original per-device token; intentional leave during match forfeits its position.
- RLS is enabled on every private table, with no direct read/write grants to browser roles. Only the scoped dispatcher is executable through a public invoker wrapper. The importer requires service-role access; the update does not change existing legacy RPCs.
- A country is optional, self-declared. Each ranked participant consents to publishing nickname, represented country, match scores. National ranks aggregate participant game points; player country filter uses declared country. Casual rooms never enter ranks.
- This is not full cheat prevention: browser players can look up public photo filenames, known capital locations, or use external search. This is an independent single-photo location game, not Google Street View navigation. Photo licenses and source data may later change; refresh catalogue through the guarded importer.

## Availability

Supabase Free projects can pause when unused. If rooms cannot connect, restore the geo-nexus project in the dashboard. It is not necessary to purchase a new project. The database schema, importer, and live hosted data are separate from GitHub Pages; the web frontend becomes available only after the PR is merged and Pages deploys.

## Live multiplayer acceptance (required in same-repository PR CI)

After `bun install`, `bash scripts/build.sh`, and `bunx playwright install chromium --with-deps`, serve `dist/` with `python3 -m http.server 8765 -d dist`. In another terminal run:

```sh
node tests/e2e-arena-live.mjs http://localhost:8765/
```

The **Live multiplayer (hosted Supabase)** CI job runs this against the actual deployed `gn_arena_action` HTTPS endpoint using the normal frontend public key and independent Chromium browser contexts, not intercepted RPCs or a replacement server. It exercises:

- Private 1v1 creation, invite URL, full-room and non-member rejection, host-only and ready gates, reconnect after reload, transport outage and recovery, all five rounds, actual 15-second timer/timeout and late-pick rejection, independent distance/score calculations, and both clients' final result.
- Private 2v2 with four independent sessions, real scenic image decoding and attribution, shared prompt/hidden answers, four-player reveal, team scoring, partial and whole-team forfeits.
- Private street encounter with decoded external photo and reveal source, plus forfeit; the actual leaderboard is read and checked for the run's unique QA names.
- Pointer input on the actual map (no test-only map hook), normal public API requests, and absence of page errors.

The live test intentionally creates only unranked, private rooms. It never joins the public matchmaking queue or publishes test ranking rows; public matchmaking and ranking writes remain covered by the rollback-only SQL integration suite and the mocked UI suite. It attempts to close/forfeit all its own rooms even on failure; finished/cancelled room records follow the service's normal expiry. No service-role key or database credential is required. External photo/network availability and the Supabase Free project's active status are real dependencies; failures fail the live job rather than falling back to a mock. GitHub Actions uses a single serialized live job on same-repository PRs; fork PRs run only isolated checks.
