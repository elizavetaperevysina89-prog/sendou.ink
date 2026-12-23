# Design: Weapon Meta Analysis

## Context

See `proposal.md` - Why. Relevant current state and constraints found in the codebase:

- Weapon picks live in `ReportedWeapon` (`app/db/tables.ts`): exactly one of `groupMatchId` (SendouQ), `tournamentMatchId` (tournaments) or `lobbySetId` (lobbies) is set, plus `mapIndex`, `userId`, `weaponSplId`, `createdAt` and nullable `ingestedMatchId` (scanner). Tournament weapons are stamped with the tournament start time (`ReportedWeaponRepository.upsertOwnTournament`).
- Tournament map results: `TournamentMatchGameResult` joins `ReportedWeapon` on `matchId = tournamentMatchId AND number - 1 = mapIndex`, gives `mode`, `winnerTeamId`; `TournamentMatchGameResultParticipant` gives the player's `tournamentTeamId`. Finalized tournaments have `Tournament.isFinalized = 1`, tier `Tournament.tier` (`TournamentTierNumber` 1=X..9=C), format via `Tournament.settings.minMembersPerTeam` (default 4), test flag `settings.isTest`, division results in `TournamentResult` (`placement`, `participantCount`).
- SendouQ map results: `GroupMatch` -> `GroupMatchMap` (`index`, `mode`, `winnerGroupId`), members via `GroupMember`, group tier snapshot on `Group.tierName` (`TierName | null`, `tierIsPlus`). Canceled matches delete their `ReportedWeapon` rows.
- Existing season aggregation precedent: `LeaderboardRepository.findSeasonPopularUsersWeapon` (unions SendouQ and tournament reports; SendouQ windowed by `GroupMatch.createdAt`, tournaments by `ReportedWeapon.createdAt`; season range `Seasons.nthToReportingDateRange`).
- Builds: `BuildRepository.countAllPublicByWeaponId()` returns `Map<canonicalWeaponId, count>`; `BuildRepository.findNewestBuildPerOwnerByWeaponId` + `popularBuilds()` (`app/features/build-stats/build-stats-utils.ts`) + `PopularBuildCard` (already links to `analyzerPage({ weaponId, abilities })`) are the popular builds building blocks.
- DB conventions: tables are interfaces in `app/db/tables.ts` registered in `DB`, camelCase columns, JSON columns typed `JSONColumnType<T>` and registered in `app/db/json-columns.ts`; `app/db/schema.test.ts` enforces AUTOINCREMENT on generated integer PKs, FKs for `*Id` columns (allowlist `NOT_FOREIGN_KEYS` for game data), and indexes on FK columns.
- Routine architecture: `Routine` class, arrays in `app/routines/list.server.ts`, daily array scheduled at 04:00 UTC; tests use `vi.useFakeTimers`/`setSystemTime` and factories.
- Cache: shared `cache` (`app/utils/cache.server.ts`, LRU `Map` with `get/set/delete/clear`) + `cachified`; `refreshCaches()` and `app/test-setup.ts` call `cache.clear()`.
- Public API: routes in `app/features/api-public/routes/` registered inside the `layout("features/api-public/routes/api.layout.tsx", [...prefix("/api", ...)])` block of `app/routes.ts`; layout applies `apiCorsMiddleware` + `apiAuthMiddleware` (Bearer read/write tokens); response types in `app/features/api-public/schema.ts` are annotated `/** GET /api/... */` and power living docs; `e2e/api-public.spec.ts` derives `DOCUMENTED_READ_ENDPOINTS` from those comments and asserts each matches an entry in its `paths` list and returns 200 with a read token.
- UI building blocks: `Table`, `SortableTableHeader`, `SendouChipRadioGroup`, `SendouSelect`, `SendouSection`, `LineChart` (hard-coded 3 distinct series colors, needs >= 2 points for a visible line, throws/renders garbage on empty series), `WeaponImage`/`ModeImage` (CDN AVIF via shared components), `analyzerPage`, search params module (`SearchParams.define`, `SP.param`, round-trip tests required), `Seasons.current`/`nthToReportingDateRange`, `getTentativeTier`, `Format`-ish team sizes from `versusShort`.

## Goals / Non-Goals

**Goals:**

- Deterministic, idempotent daily snapshots that can be aggregated once and read cheaply; exact SQL-level aggregation of picks, wins and normalized tournament placement.
- Pure, unit-tested core for all formulas, tier mapping, match score, forecast and trend series building.
- Cached reads with explicit invalidation on routine writes and on standard cache refresh.
- Cohesive public API scope backed by the existing auth/CORS layout and living docs bookkeeping.
- New pages and three page integrations without changing existing widget registry, event/test ids or breaking any current unit/e2e test.

**Non-Goals:**

- Scanner (`IngestedMatch`) or lobby (`lobbySetId`) weapon sources, per-stage/per-map weapon meta, write/mutation endpoints, real-time updates.
- New profile widgets, new CDN/static image or OG image assets.
- A new chart library or changes to `LineChart`'s public API beyond rendering single-point series.

## Decisions

### D1. Single `WeaponMetaStats` snapshot table

One table, one row per snapshot day x slice x weapon; historical snapshots are rows with older `snapshotAt` (alternative "current + history" tables was rejected: duplicated write/read logic, and the natural unique key already guarantees one row per slice per day).

`app/db/tables.ts`:

```ts
interface WeaponMetaStats {
	id: GeneratedAlways<number>;
	/** UTC day start (unix seconds) of the day the snapshot was computed */
	snapshotAt: number;
	weaponId: MainWeaponId;
	mode: WeaponMetaMode; // "SZ" | "TC" | "RM" | "CB" | "ALL"
	timeframe: WeaponMetaTimeframe; // "week" | "month" | "season"
	format: WeaponMetaFormat; // "4v4" | "3v3" | "2v2"
	skill: WeaponMetaSkill; // "ALL" | TierName
	pickRate: number;
	winRate: number;
	averagePlacement: number | null;
	sampleSize: number;
	tierDistribution: JSONColumnType<TierDistribution>;
	buildCount: number;
	createdAt: Generated<number>;
}
```

- Types live in the feature: `app/features/weapon-meta/weapon-meta-types.ts` (`WeaponMetaMode`, `WeaponMetaTimeframe`, `WeaponMetaFormat`, `WeaponMetaSkill`, `TierDistribution = Partial<Record<TierName, number>>`, row/point types) and `weapon-meta-constants.ts`. `tables.ts` imports these types the same way it already imports `TierName`.
- **`weaponId` instead of `weaponSplId`**: the requirement names the column `weaponId`. `app/db/schema.test.ts` requires every non-`SplId` `*Id` column to be an FK unless listed in `NOT_FOREIGN_KEYS`; add `"WeaponMetaStats.weaponId": "game data"` to that map (there is no `Weapon` table; game ids are excluded there by design) and to the test's expected columns.
- `id` is `integer primary key autoincrement` (satisfies schema.test). Unique index `weapon_meta_stats_snapshot_slice` on `(snapshotAt, timeframe, mode, format, skill, weaponId)` gives idempotency and serves latest-snapshot lookups; index `weapon_meta_stats_weapon_snapshot` on `(weaponId, snapshotAt)` serves detail/trends. No FKs -> no FK index requirement from schema.test.
- `mode` includes `"ALL"`: an aggregate row pooling SZ/TC/RM/CB computed exactly in the aggregation (needed by the tournament card, profile match and calendar forecast). The public API/UI mode filter exposes only the four ranked modes.
- Migration (new file via `pnpm run migrate:new "weapon meta stats"`): `db.transaction().execute(...)`, `createTable("WeaponMetaStats")` with `real` columns for rates/placement, `.modifyEnd(sql\`strict\`)`, then both `createIndex` calls. JSON registration: add `"WeaponMetaStats.tierDistribution"` to `app/db/json-columns.ts` (alphabetical).
- Rows are persisted only where `sampleSize > 0`; the minimum sample threshold (30) is applied at read/API/UI time so low-sample detail rows still exist (and empty slices do not bloat the table).

### D2. SQL/Kysely aggregation, then pure merge

Two grouped queries in `app/features/weapon-meta/WeaponMetaRepository.server.ts`, run per timeframe window (6 queries per daily run):

- **SendouQ**: `ReportedWeapon rw` inner join `GroupMatch gm` (`gm.id = rw.groupMatchId`), inner join `GroupMatchMap map` (`map.matchId = gm.id AND map.index = rw.mapIndex`), inner join `GroupMember own` (`own.userId = rw.userId AND own.groupId IN (gm.alphaGroupId, gm.bravoGroupId) AND own.createdAt <= gm.createdAt` - the createdAt guard prevents double counting a player who later joined the other group), inner join `Group g` (`g.id = own.groupId`). Group by `rw.weaponSplId, map.mode, g.tierName`; select count as picks and `sum(case when map.winnerGroupId = own.groupId then 1 else 0 end)` as wins. Filters: `rw.groupMatchId is not null`, `rw.ingestedMatchId is null`, `map.winnerGroupId is not null`, `gm.confirmedAt is not null`, `map.mode in rankedModesShort`, window on `gm.createdAt`. Format is always `4v4`.
- **Tournaments**: `ReportedWeapon rw` inner join `TournamentMatchGameResult g` (`g.matchId = rw.tournamentMatchId AND g.number - 1 = rw.mapIndex`), inner join `TournamentMatchGameResultParticipant p` (`p.matchGameResultId = g.id AND p.userId = rw.userId AND p.tournamentTeamId is not null`), inner join `TournamentMatch m`, `TournamentStage s`, `Tournament t`, left join `TournamentResult tr` (`tr.tournamentId = t.id AND tr.userId = rw.userId`). Group by `rw.weaponSplId, g.mode, t.tier, coalesce(json_extract(t.settings, '$.minMembersPerTeam'), 4)`. Select picks, wins (`case when g.winnerTeamId = p.tournamentTeamId then 1 else 0 end`), `placementSum = sum(case when tr.placement is not null and tr.participantCount > 0 then cast(tr.placement as real) / tr.participantCount end)`, `placementCount = count(case when tr.placement is not null and tr.participantCount > 0 then 1 end)`. Filters: `rw.tournamentMatchId is not null`, `rw.ingestedMatchId is null`, `t.isFinalized = 1`, `coalesce(json_extract(t.settings, '$.isTest'), 0) = 0`, `g.winnerTeamId is not null`, `g.mode in rankedModesShort`, window on `rw.createdAt` (tournament start stamp).

Pure core (`app/features/weapon-meta/core/WeaponMeta.ts`) merges the grouped rows:

- Canonicalize weapons with `canonicalWeaponSplId` (alt skins fold into the base weapon, matching `BuildWeapon`/build counts).
- Map tournament tiers with `tournamentTierToSkillBucket`; `formatFromTeamSize(4|3|2)`, unsupported sizes dropped.
- Accumulate per `(mode, format, skill)` for `ALL`, the four modes and `"ALL"`-mode aggregate (by summing pick/win/placement totals across modes before dividing, so the ALL-mode row is exact); merge sources; then `pickRate`, `winRate`, `averagePlacement`, `tierDistribution`, `buildCount` (from `BuildRepository.countAllPublicByWeaponId()` looked up by canonical id, `0` when absent; built independently of match stats).
- Threshold helper `isBelowThreshold(sampleSize)`; `pickRate` denominator is all picks in the same `(mode, format, skill)` slice; rows with zero total picks produce no rows.

### D3. Skill buckets and tier mapping module

`app/features/weapon-meta/core/SkillBuckets.ts`: `SKILL_BUCKETS = ["ALL", ...TIERS.map(t => t.name)]`, `TOURNAMENT_TIER_TO_SKILL_BUCKET: Record<TournamentTierNumber, TierName>` = `{1: LEVIATHAN, 2: DIAMOND, 3: PLATINUM, 4: GOLD, 5: GOLD, 6: SILVER, 7: BRONZE, 8: IRON, 9: IRON}`, `tournamentTierToSkillBucket(tier: TournamentTierNumber | null): TierName | null` (null -> null), `formatFromTeamSize(size: number | null | undefined): WeaponMetaFormat | null` (2->2v2, 3->3v3, 4/undefined/null->4v4, else null). SendouQ picks use `Group.tierName` only (plus flag ignored; null tier -> ALL only). Untiered tournament picks count only in ALL and not in `tierDistribution` keys.

### D4. Daily routine, windows, idempotency, retention

- `app/routines/computeWeaponMetaStats.ts` exports `ComputeWeaponMetaStatsRoutine = new Routine({ name: "ComputeWeaponMetaStats", func: ... })`, added to the `daily` array in `app/routines/list.server.ts`.
- Logic lives in `app/features/weapon-meta/core/WeaponMetaSnapshots.server.ts` exposing `computeWeaponMetaSnapshots({ now })` (routine passes `new Date()`; tests can also inject or use fake timers).
- `snapshotAt` = UTC day start (unix seconds) of `now`. Windows: week `[snapshotAt - 6*86400, snapshotAt + 86400)`, month `[snapshotAt - 29*86400, snapshotAt + 86400)`; season = `Seasons.nthToReportingDateRange` of `Seasons.current(snapshotDay)` else latest started season (`Seasons.allStarted(snapshotDay)[0]`), both ends inclusive like existing season queries; no started season -> no season rows. Helpers `snapshotDayStart`, `timeframeWindow` live in core (`TrendWindows.ts` shared with trend reads).
- Write: inside `db.transaction()` (chunked `insertInto` values to stay under SQLite bind limits): delete rows where `snapshotAt = snapshotAt`, insert new rows, delete rows where `snapshotAt < snapshotAt - 180*86400`. Re-running the same day replaces that day (no duplicates, same values for the same underlying data).
- After commit call `clearWeaponMetaCache()`.
- No seed/dev routine registration needed beyond the routine list; `seed` optionally gets a small `seedWeaponMetaStats` dev module called from `app/db/seed/index.ts` so `pnpm run dev` shows data on `/weapon-meta` (factories wrap the repository insert).

### D5. Read cache with tracked keys

`app/features/weapon-meta/core/WeaponMetaCache.server.ts` wraps read queries with `cachified` over the shared `cache`:

- Keys prefixed `weapon-meta:` built from normalized filters; TTL `ttl(hoursToMilliseconds(12))`, `staleWhileRevalidate: ttl(hoursToMilliseconds(24))`.
- Every key used is recorded in a module-level `Set<string>`; `clearWeaponMetaCache()` deletes those keys from `cache` (LRU has `delete()`; no key enumeration) and clears the set. Standard `refreshCaches()`/test setup already call `cache.clear()`, so no change is needed there.
- Exposed cached reads: `findWeaponMetaOverview(filters)` (reliable-only, sorted), `findWeaponMetaDetail(weaponId, filters)` (includes `belowThreshold`), `findWeaponMetaTrends(weaponId, filters)`, `findWeaponMetaComparison(weaponIds, filters)`, `findFormatMetaSlices()` (ALL-mode season rows for all formats/skills at latest snapshot, used by the three integrations).

### D6. Read queries and trend windows

`WeaponMetaRepository.server.ts` (read functions before write functions, private helpers last):

- `findLatestSnapshotAt()` -> `max(snapshotAt)`.
- `findOverview({ mode, timeframe, format, skill, sort, snapshotAt })`: filters `sampleSize >= 30`, sorts desc by `pickRate`/`winRate` or ascending by `englishWeaponName(weaponId)` in JS (names are not in the DB).
- `findWeaponStat(...)`: single row or null, no threshold filter.
- `findTrends({ weaponId, mode, timeframe, format, skill, window })`: rows with `sampleSize >= 30` ordered by `snapshotAt` asc.
- `findFormatSlices({ timeframe })`: ALL-mode rows, `sampleSize >= 30`, for a snapshot.
- `findUpcomingTournaments({ from, to })`: `Tournament` joined to its `CalendarEvent`/`CalendarEventDate` rows (`startsAt` in `(from, to]`), `isFinalized = 0`, `isTest` false, selecting id, name, organizationId, startsAt, tier, settings (team size resolved via `formatFromTeamSize`). Used by the calendar forecast.
- Trend window for a timeframe (`TrendWindows.ts`, pure): week = snapshot days in `[latest - 6*86400, latest]`, month = `[latest - 29*86400, latest]`, season = reporting range of the season current at `latest` (or latest started), null when none.

### D7. Public API endpoints

- Four route modules in `app/features/api-public/routes/`: `weapon-meta.overview.ts`, `weapon-meta.$weaponId.ts`, `weapon-meta.trends.ts`, `weapon-meta.comparison.ts`; registered in `app/routes.ts` inside the existing api-public layout `prefix("/api", [...])` block (no middleware changes; Bearer+CORS inherited).
- Query parsing: `const url = new URL(request.url); const parsed = v.safeParse(schema, Object.fromEntries(url.searchParams));` - `Object.fromEntries` does not hit the `no-raw-search-params` Biome rule (only `.get/.getAll/.has` are flagged) and lets the endpoint return `400` on invalid values (the search-params module is total and never fails). Invalid -> `Response.json({ error: "Invalid query parameters" }, { status: 400 })`. Repeated params collapse to last value (documented, not required).
- `$weaponId`: `parseParams({ params, schema: v.object({ weaponId: weaponSplId }) })` (from `~/utils/remix.server`) throws 404 for invalid/unknown weapon ids.
- Shared feature query schemas in `app/features/weapon-meta/weapon-meta-schemas.ts`: `sliceQuerySchema` (mode default `SZ`, timeframe default `season`, format default `4v4`, skill default `ALL`), `overviewQuerySchema` adds `sort` (`pickRate` default), `trendsQuerySchema` requires `weaponId`, `comparisonQuerySchema` requires `weapons`: comma-separated, 2-3 distinct valid main weapon ids parsed to numbers (invalid count/duplicates/non-weapon -> 400).
- Responses typed from `app/features/api-public/schema.ts` additions with the required comment format:
  - `/** GET /api/weapon-meta/overview */ export interface GetWeaponMetaOverviewResponse { snapshotAt: number | null; weapons: WeaponMetaStat[] }`
  - `/** GET /api/weapon-meta/{weaponId} */ export interface GetWeaponMetaDetailResponse { weaponId: number; snapshotAt: number | null; stat: (WeaponMetaStat & { belowThreshold: boolean }) | null }`
  - `/** GET /api/weapon-meta/trends */ export interface GetWeaponMetaTrendsResponse { weaponId: number; points: WeaponMetaTrendPoint[] }`
  - `/** GET /api/weapon-meta/comparison */ export interface GetWeaponMetaComparisonResponse { snapshotAt: number | null; weapons: Array<{ weaponId: number; stat: (WeaponMetaStat & { belowThreshold: boolean }) | null; trend: WeaponMetaTrendPoint[] }> }`
  - `WeaponMetaStat` = `{ weaponId, pickRate, winRate, averagePlacement: number | null, sampleSize, tierDistribution, buildCount }`; `WeaponMetaTrendPoint` = `{ snapshotAt, pickRate, winRate, averagePlacement, sampleSize }`. No snapshot -> 200 empty shapes (`snapshotAt: null`, empty arrays / null stat).
- Docs/e2e bookkeeping: `e2e/api-public.spec.ts` `paths` list gets `/api/weapon-meta/overview`, `/api/weapon-meta/40`, `/api/weapon-meta/trends?weaponId=40`, `/api/weapon-meta/comparison?weapons=40,41`; the documented-endpoint assertion matches the pathname only (`apiPath.split("?")[0]`) so query-required endpoints match. Refresh `docs/site/api-examples.json` and `docs/site/visits.json` via `pnpm run docs:capture` (or `checks:push` + capture).

### D8. UI pages, URL state, charts

Feature folder `app/features/weapon-meta/`:

- `weapon-meta-search-params.ts`: `weaponMetaSearchParams = SearchParams.define({ mode: SP.param(v.picklist(rankedModesShort), { default: "SZ", loader: true }), timeframe: SP.param(v.picklist(WEAPON_META_TIMEFRAMES), { default: "season", loader: true }), format: SP.param(v.picklist(WEAPON_META_FORMATS), { default: "4v4", loader: true }), skill: SP.param(v.picklist(WEAPON_META_SKILLS), { default: "ALL", loader: true }), sort: SP.param(v.picklist(["pickRate", "winRate", "name"]), { default: "pickRate", loader: false }), order: SP.param(v.picklist(["asc", "desc"]), { default: "desc", loader: false }) })` plus `weaponMetaDetailSearchParams` with mode/timeframe/format/skill; round-trip + garbage-decode tests.
- `weapon-meta-urls.ts`: `WEAPON_META_PAGE`, `weaponMetaPage()`, `weaponMetaWeaponPage(weaponId)`.
- Routes registered in `app/routes.ts`: `route("/weapon-meta", "features/weapon-meta/routes/weapon-meta.tsx")` and `route("/weapon-meta/:weaponId", "features/weapon-meta/routes/weapon-meta.$weaponId.tsx")`; route files re-export loaders from `loaders/`, declare `handle: SendouRouteHandle = { i18n: ["weapon-meta"], breadcrumb }`, `meta` via `metaTags`/`ogPageImage` (existing page), `shouldRevalidate = weaponMetaSearchParams.shouldRevalidate`.
- Overview loader `loaders/weapon-meta.server.ts`: parse filters; call cached overview + trends for the top 3 by pick rate; filters change -> loader rerun, sort/order are URL-only (`loader: false`) and the component sorts client-side (localized names from `t("weapons:MAIN_<id>")`).
- Overview component: `Table` + `SortableTableHeader` adapted to write `sort`/`order` search params (cycling asc/desc, null back to default), mode `SendouChipRadioGroup` with `ModeImage` (as in `lobbies.weapon-roll-test.tsx`), `SendouSelect` for timeframe/format/skill, `WeaponImage` + weapon name linking to detail, empty state.
- Detail loader `loaders/weapon-meta.$weaponId.server.ts`: validate `weaponId` (404 on failure), stats tables for all modes x skill for the selected timeframe/format via `findFormatSlices`-style query filtered by weapon (or a `findWeaponSlices({ weaponId, timeframe, format })` repository read), trend points for the selected filter, popular builds using `BuildRepository.findNewestBuildPerOwnerByWeaponId({ weaponId: canonicalWeaponSplId, updatedSince: null })` + `popularBuilds()` (limit top builds), `slug` for build links (`weaponSlug`/`weaponBuildsLayoutData`). Render `PopularBuildCard` (already links to `analyzerPage`) or the same analyzer link; empty state linking to the weapon builds page.
- Charts: `app/features/weapon-meta/components/WeaponTrendChart.tsx` wraps `LineChart`; core `TrendSeries.ts` (`MAX_TREND_SERIES = 3`) keeps at most 3 series ordered oldest->newest and reports whether every series' slice is a single point. Zero points -> no-data text instead of `LineChart` (avoids existing empty-series crash). Single point -> render the point visibly: extend `app/components/LineChart.tsx` to draw a dot (`<circle>` with the series color class) for any series with exactly one point (alternative padding/duplicating the point rejected: fabricates data; summary-only rejected for mixed series). Additive change; existing multi-point usages are untouched.

### D9. Integrations

- **Tournament info**: extend `app/features/tournament/loaders/to.$id.info.server.ts` with `weaponMeta: Array<{ weaponId, pickRate, winRate }>` from the cached ALL-mode season slice for `formatFromTeamSize(tournament.minMembersPerTeam)` and bucket `tournamentTierToSkillBucket(ctx.tier) ?? (!hasStarted ? tournamentTierToSkillBucket(ctx.tentativeTier) : null) ?? "ALL"`, top 5, `[]` for 1v1 or missing data. New `components/TournamentWeaponMetaCard.tsx` rendered as a `SendouSection` in `to.$id.info.tsx` after the fact cards/description (no existing markup, ids or `<h1>`/`<header>` touched - e2e `TournamentInfoPage` locators stay valid). Add `"weapon-meta"` to that route's `handle.i18n`.
- **Profile seasons**: extend `app/features/user-page/loaders/u.$identifier.seasons.server.ts` with `weaponMetaMatch: { percentage, weapons: Array<{ weaponId, usageShare, pickRate, winRate }> } | null` computed by pure `core/ProfileMetaMatch.ts` from the season's reported weapons (already loaded for `statsPeek.topWeapon`) and the cached ALL-mode season 4v4 ALL-skill slice; `null` when either side is empty (keeps e2e green on datasets without snapshots). New `components/SeasonWeaponMetaMatchCard.tsx` rendered inside `u.$identifier.seasons.tsx` overview (a `SendouSection`), not registered in `user-page/core/widgets/portfolio.ts` or widget schemas; widget tests stay untouched. Add `"weapon-meta"` to the seasons route `handle.i18n`.
- **Calendar**: extend `app/features/calendar/loaders/calendar.server.ts` with `upcomingWeaponMeta: Array<{ tournamentId, name, url, startsAt, bucket, weapons: Array<{ weaponId, pickRate, winRate }> }>` built from `WeaponMetaRepository.findUpcomingTournaments({ from: now, to: now + 30 days })` (nearest 5, confirmed tier else `getTentativeTier(organizationId, name)` for unstarted events, format supported) + cached `findFormatMetaSlices()` through pure `core/UpcomingMeta.ts` (resolve bucket -> fallback ALL -> omit when empty; top 3 reliable weapons by pick rate). New `components/UpcomingMetaPanel.tsx` rendered between `FiltersBar` and the day columns with its own `data-testid="upcoming-meta-panel"`; it never renders `TournamentCard`, never reuses `tournament-card`/`clock-header-time`/`hidden-events-button`/`today-header` ids, so e2e calendar event counts are unchanged. Add `"weapon-meta"` to `calendar.tsx` `handle.i18n`.

### D10. i18n, assets and changelog

- New namespace `weapon-meta`: `locales/en/weapon-meta.json`, imported in `app/modules/i18n/resources.server.ts` and `resources.browser.ts`, declared in `handle.i18n` of all routes rendering the feature's components (`weapon-meta`, `weapon-meta.$weaponId`, `to.$id.info`, `u.$identifier.seasons`, `calendar`). Weapon names from `weapons` namespace, modes from `game-misc` (both always loaded). Only English keys added; run `pnpm run i18n:sync` only if keys get removed/renamed later; unused-key check must pass.
- No new external assets: use `WeaponImage`, `ModeImage`, bundled lucide icons, `Sendou*` elements. No new `OG_IMAGE_PAGES`/`NAV_ICONS` entry (that would need a new CDN OG image); pages use `ogPageImage("default")`/existing page image.
- Changelog entry `changelog/2026-12-23-weapon-meta-analysis.md` (`type: feature`, `navItem: builds` as the closest existing weapon page icon), written for users.

### D11. Tests and factories

- Factory: `WeaponMetaStatsFactory` in `app/db/seed/factories/` wrapping a `WeaponMetaRepository.insertRows` write (the `no-raw-db-writes-in-tests` rule forbids direct db inserts); optional `seedWeaponMetaStats` dev seed.
- Core unit tests (`core/*.test.ts`): pick/win rate, normalized placement, threshold boundary, tier mapping table, `formatFromTeamSize`, tier distribution, snapshot row merge (canonical folding, ALL mode, untiered), profile match (100/0/88/empty), forecast (precedence/fallback/horizon/1v1/empty), trend series (cap 3, single point, 0 points) and trend windows (boundaries, season fallback), search params round-trip/garbage.
- Repository tests (`WeaponMetaRepository.server.test.ts`): SQL aggregation from `SQMatchFactory` + `SQReportedWeaponFactory` (tier from group, win from map winner, unplayed map excluded, scanner/lobby ignored) and `TournamentFactory.createPlayed`/`finalize` + `TournamentReportedWeaponFactory` (finalized only, placement/participantCount normalization, tier mapping, format from settings), snapshot replace/delete, latest-snapshot reads, threshold filtering, cache hit/invalidate. Use `UserFactory.pool()`.
- Routine test (`app/routines/computeWeaponMetaStats.test.ts`): fake timers, computed dimensions, re-run same day idempotent, next day history kept, retention 180-day boundary, cache cleared after run.
- API tests: route `*.test.ts` via `wrappedLoader` (filters, defaults, sorting, 400s, 404, empty data) and `e2e/api-public.spec.ts` path list + Bearer read-token 200s and explicit filter/400/404/auth requests.
- UI tests: browser tests for overview table (sort via URL, filter via URL, single-point chart state, empty state), detail page (tables, low-sample marker, popular builds + analyzer link, no data), the three integration components, loader tests for overview/detail/calendar/info/seasons loaders, and a single-point `LineChart` browser test.
- Checks: `pnpm run checks` (unit, typecheck, biome, knip production, CSS vars, unused translations), `pnpm run checks:push` (browser tests + docs build) since new routes/docs/changelog are touched, plus `pnpm run docs:capture`.

## Risks / Trade-offs

- [Snapshot row volume: up to 5 modes x 3 formats x 8 skills x 3 timeframes x ~60 weapons per day, kept 180 days] -> only rows with `sampleSize > 0` are written and old days are pruned; the unique index keeps latest-snapshot reads fast; chunked inserts inside one transaction.
- [Aggregation over `ReportedWeapon` needs several joins; wrong `mapIndex`/`number - 1` or group membership could double count] -> `own.createdAt <= gm.createdAt` guard, `p.tournamentTeamId is not null`, explicit exclusion of null winners/scanner/lobby rows; covered by repository tests against real SQLite.
- [Shared `LineChart` change could affect existing charts] -> change is additive (only draws a dot for single-point series, which currently render nothing); existing usages keep >= 2 points; add a browser test for the single point case.
- [Cache staleness after a snapshot write or between tests] -> routine calls `clearWeaponMetaCache()`; shared `cache.clear()` in `refreshCaches`/test setup clears the same entries; cache tests verify invalidation.
- [E2E fixtures have no snapshots, so new cards could hide or endpoints could 404] -> all endpoints return 200 with empty shapes and cards/panel are hidden without data; the public API e2e path list covers all four endpoints; documented-endpoint matching adjusted to pathname for query-required endpoints.
- [Existing page tests/locators broken by integrations] -> cards are additive sections with distinct test ids, no widget registry/schema changes, no reuse of calendar/tournament e2e locators.
- [`weaponId` allowlisting in `schema.test.ts` could be mistaken for missing FK] -> documented reason `"game data"` next to the `NOT_FOREIGN_KEYS` entry, consistent with other SplId conventions.

## Migration Plan

1. Add migration, `tables.ts` interface, `json-columns.ts` entry, `NOT_FOREIGN_KEYS` entry; run migrations on dev DB (`$env:DB_PATH = "db.sqlite3"; pnpm run migrate up`) - the test DB rebuilds automatically.
2. Deploy feature code (repository, core, routine, API, UI, integrations, i18n, changelog). The routine runs on the next 04:00 UTC daily tick; endpoints return empty data until then; cards/panel stay hidden until the first snapshot exists.
3. Rollback: revert the change; the new table is additive and unused by old code (leave or drop it in a follow-up migration).
