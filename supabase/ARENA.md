# GEO//ARENA Backend

The hosted geo-nexus project is already seeded. The new tables live in the private `gn_arena` schema, separate from the legacy quiz-duel tables.

## Install on a new database

1. Execute `supabase/arena_v2.sql` (195 countries/capitals included). Do not expose `gn_arena` as a PostgREST schema. The browser uses only `public.gn_arena_action`; all writes and reads of private match state pass a high-entropy device capability whose SHA-256 is checked server-side. Public ranking reads intentionally contain only consented data.
2. Deploy `supabase/functions/arena-photo-import/index.ts` as `arena-photo-import`, with JWT verification enabled. Configure a strong `ARENA_IMPORT_SECRET` secret through the Supabase dashboard. Invoke only as an operator using the service-role authorization header and `x-arena-import-token`; never put these in the website or GitHub. The function uses the existing service-role environment internally to call the insert-only import RPC.
3. POST JSON `{"mode":"scenic","source":0,"pages":8}` and continue using the returned `cursor` in the next request until the category is exhausted or the target count is met. Try subsequent source indices for coverage. For street use `mode:"street"`. Do not make a large number of simultaneous Commons requests. Each request checks coordinates, image size/type, eligible CC BY/BY-SA/CC0/PD license, source and attribution, and unique SHA-1. Photos use external Wikimedia thumbnail URLs; list and source links display on reveal.
4. Verify `select mode,count(*),count(distinct sha1) from gn_arena.locations group by mode;`. Scenic must contain at least 1000, street at least 50; unavailable modes are explicitly disabled. The initial hosted import verified 1068 scenic, 202 street and 195 capitals; zero missing attribution/license/coordinate fields. The ephemeral admin seed credential was revoked by redeploying without its hash.
5. Run `tests/arena_db.sql` using an admin SQL connection, with a fully seeded dataset. It creates a private transaction of test rooms and rolls back; no fake scores remain. Browser integration tests mock the RPC to avoid inserting test data into production.

## Server behavior

- Row-level locks serialize room changes; clock timestamps are taken after the lock. Each player can submit one guess per round. Server computes great-circle distance and integer exponential points. First submitted guess changes the deadline to the earlier of its existing deadline or 15 seconds after the submission. In 2v2 the first individual locks the shared clock for all unconfirmed players.
- The server reveals the target and other picks only when every active member locks or the deadline expires. Missing guesses earn 0. Room progression occurs on polls/requests, not a background scheduler. A disconnected browser can resume using its original per-device token; intentional leave during match forfeits its position.
- RLS is enabled on every private table, with no direct read/write grants to browser roles. Only the scoped dispatcher is executable through a public invoker wrapper. The importer requires service-role access; the update does not change existing legacy RPCs.
- A country is optional, self-declared. Each ranked participant consents to publishing nickname, represented country, match scores. National ranks aggregate participant game points; player country filter uses declared country. Casual rooms never enter ranks.
- This is not full cheat prevention: browser players can look up public photo filenames, known capital locations, or use external search. This is an independent single-photo location game, not Google Street View navigation. Photo licenses and source data may later change; refresh catalogue through the guarded importer.

## Availability

Supabase Free projects can pause when unused. If rooms cannot connect, restore the geo-nexus project in the dashboard. It is not necessary to purchase a new project. The database schema, importer, and live hosted data are separate from GitHub Pages; the web frontend becomes available only after the PR is merged and Pages deploys.
