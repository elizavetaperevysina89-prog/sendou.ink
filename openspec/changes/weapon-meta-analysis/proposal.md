# Proposal: Weapon Meta Analysis

## Why

sendou.ink records weapon picks on SendouQ maps and tournament matches (`ReportedWeapon`) and public builds per weapon (`BuildRepository`), but nothing turns that data into a view of the current meta: which weapons are picked, which win, at which skill level, and how that changes over time. Players have to guess what is strong at their level, tournament organizers and calendar browsers get no signal about what to expect in upcoming events, and API consumers cannot query aggregated weapon stats at all. This change adds a periodically computed, persisted and cached weapon meta dataset with public API, UI pages and three integrations on existing pages.

## What Changes

- New persisted `WeaponMetaStats` entity (migration + `app/db/tables.ts` + `app/db/json-columns.ts`): daily snapshots per `weaponId`, `mode` (SZ/TC/RM/CB), `timeframe` (week/month/season), `format` (4v4/3v3/2v2) and skill bucket (SendouQ tier `LEVIATHAN..IRON`, plus `ALL`), with `pickRate`, `winRate`, `averagePlacement`, `sampleSize`, `tierDistribution` (JSON counters per tier), `buildCount` and `snapshotAt`.
- Aggregation data sources for v1: SendouQ `ReportedWeapon` (group matches, non-scanner) and finalized tournament matches (`ReportedWeapon` joined to `TournamentMatchGameResult`/participants); popular build count from `BuildRepository`. Scanner (`IngestedMatch`) and lobby weapons are out of scope in v1.
- Pure core logic in `app/features/weapon-meta/core/`: pick rate, win rate, normalized tournament placement, minimum sample threshold, mapping of tournament tiers (X..C) into SendouQ tier buckets, tier distribution, trend series building (max 3 series, single-point handling), player-vs-meta match score and upcoming-tournament meta forecast.
- New daily routine `ComputeWeaponMetaStats` (`app/routines/`) that aggregates at SQL/Kysely level, writes idempotent daily snapshots for every dimension, stores `buildCount` separately from match stats, and invalidates the read cache; read queries are cached.
- New public API endpoints under the existing `api-public` layout (standard Bearer token auth, CORS): `GET /api/weapon-meta/overview`, `GET /api/weapon-meta/{weaponId}`, `GET /api/weapon-meta/trends`, `GET /api/weapon-meta/comparison`, with published response types in `app/features/api-public/schema.ts`, 400 on invalid query params and 404 on unknown weapon.
- New UI pages `/weapon-meta` (sortable, filterable current meta table with trend charts) and `/weapon-meta/:weaponId` (per-slice stats tables, trend charts, popular builds, link to the Build Analyzer), built with React, CSS Modules, i18next and existing image/icon components only.
- Three integrations without adding new profile widgets: a weapon meta card for the tournament format on the tournament info page, a "preferences vs current meta" card on `/u/:identifier/seasons`, and an "Upcoming meta" panel on `/calendar`.
- Extended test coverage at every layer (core unit tests, repository/SQLite tests, routine idempotency tests, API route and Bearer-auth tests, loader/browser tests for pages and integrations) plus the repo-wide checks (unit tests, typecheck, biome, knip, CSS vars, unused translations).

Out of scope: scanner scoreboard and lobby weapon sources, changes to profile widget registry/widgets (to keep widget tests intact), new external static image/CDN assets, write/mutation API endpoints, real-time updates.

## Capabilities

### New Capabilities

- `weapon-meta/stats`: persisted `WeaponMetaStats` snapshots, aggregation rules (pick rate, win rate, normalized placement, sample threshold, tier distribution, builds count), skill bucket model and tournament tier mapping, daily snapshot routine, cache and read repository.
- `weapon-meta/api`: the four public `/api/weapon-meta/*` read endpoints, their filters/sorting, response shapes, error semantics and Bearer auth behavior.
- `weapon-meta/ui`: the `/weapon-meta` overview and `/weapon-meta/:weaponId` detail pages, including sorting, filters, trend charts (LineChart constraints), popular builds and Build Analyzer integration.
- `weapon-meta/integrations`: the tournament info meta card, the `/u/:identifier/seasons` preferences-match card (outside the widget system), and the `/calendar` "Upcoming meta" forecast panel.

### Modified Capabilities

None. The project has no existing OpenSpec specs; the three integrations change UI of existing pages without changing their documented behavior.

## Impact

- Database: new migration and `WeaponMetaStats` table in `app/db/tables.ts`, JSON column registration in `app/db/json-columns.ts`, seeded via a factory wrapping the new repository.
- New feature code: `app/features/weapon-meta/` (core modules, repository, loaders, routes, components, search params, URLs, types/constants, tests, README).
- Routines: new `app/routines/computeWeaponMetaStats.ts` registered in the `daily` array in `app/routines/list.server.ts`; read cache uses the shared in-process cache cleared by `refreshCaches`/test setup.
- Public API: new route modules in `app/features/api-public/routes/`, entries in `app/routes.ts`, response types in `app/features/api-public/schema.ts`, additions to `e2e/api-public.spec.ts` paths and captured API examples for docs.
- Existing pages: tournament info loader/route (`to.$id.info`), user seasons loader/route (`u.$identifier.seasons`), calendar loader/route (`calendar`) gain optional card/panel data and components; no existing widget registry, test ids or e2e locators change.
- i18n: new `weapon-meta` namespace (`locales/en/weapon-meta.json`, `resources.server.ts`, `resources.browser.ts`) plus keys in the existing route namespaces where components are embedded.
- Checks: `pnpm run checks` and `checks:push` remain green (biome, knip production, CSS vars, unused translations, browser tests, docs build); a changelog entry is added for the user-facing feature.
