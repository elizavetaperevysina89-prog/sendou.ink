# Tasks

## 1. Data model and persistence

- [x] 1.1 Create `app/features/weapon-meta/weapon-meta-types.ts` (`WeaponMetaMode`, `WeaponMetaTimeframe`, `WeaponMetaFormat`, `WeaponMetaSkill`, `TierDistribution`, row/trend/snapshot types) and `weapon-meta-constants.ts` (`MIN_SAMPLE_SIZE = 30`, `SNAPSHOT_RETENTION_DAYS = 180`, `WEAPON_META_TIMEFRAMES`, `WEAPON_META_FORMATS`, `WEAPON_META_MODES` = ranked modes + `"ALL"`, `WEAPON_META_SKILLS` = `"ALL"` + `TIERS` names, `MAX_TREND_SERIES = 3`, `UPCOMING_META_HORIZON_DAYS = 30`, `UPCOMING_META_MAX_TOURNAMENTS = 5`, `UPCOMING_META_TOP_WEAPONS = 3`, `TOURNAMENT_CARD_TOP_WEAPONS = 5`); verify `pnpm run typecheck` accepts the imports from `mmr-constants` and `in-game-lists`.

- [x] 1.2 Add the `WeaponMetaStats` interface to `app/db/tables.ts` (columns per `design.md` D1: `id: GeneratedAlways<number>`, `snapshotAt`, `weaponId: MainWeaponId`, `mode`, `timeframe`, `format`, `skill`, `pickRate`, `winRate`, `averagePlacement: number | null`, `sampleSize`, `tierDistribution: JSONColumnType<TierDistribution>`, `buildCount`, `createdAt: Generated<number>`), register `WeaponMetaStats: WeaponMetaStats` in `DB`, and add `"WeaponMetaStats.weaponId": "game data"` to `NOT_FOREIGN_KEYS` in `app/db/schema.test.ts`; verify `pnpm run test:unit app/db/schema.test.ts` passes.

- [x] 1.3 Register `"WeaponMetaStats.tierDistribution"` in `app/db/json-columns.ts` (alphabetical position); verify `pnpm run test:unit app/db/json-columns.test.ts` passes.

- [x] 1.4 Create the migration with `pnpm run migrate:new "weapon meta stats"`: transaction, `createTable("WeaponMetaStats")` with `integer primary key autoincrement` id, `real` rate/placement columns, JSON text column, `createdAt` default `(strftime('%s', 'now'))`, `.modifyEnd(sql\`strict\`)`, unique index `weapon_meta_stats_snapshot_slice` on `(snapshotAt, timeframe, mode, format, skill, weaponId)` and index `weapon_meta_stats_weapon_snapshot` on `(weaponId, snapshotAt)`; verify `pnpm run test:unit app/db/schema.test.ts` and `app/db/schema.test.ts`-driven migration rebuild pass (test DB rebuilds on drift).

- [x] 1.5 Implement write functions in `app/features/weapon-meta/WeaponMetaRepository.server.ts` (`insertRows` serializing `tierDistribution` with `JSON.stringify`, `replaceSnapshot({ snapshotAt, rows })` deleting that day and inserting in chunks inside `db.transaction()`, `deleteSnapshotsBefore(timestamp)`) and add a `WeaponMetaStatsFactory` in `app/db/seed/factories/` wrapping the repository write; verify with a repository test that rows round-trip (JSON column read back as an object, `averagePlacement` null preserved) using the factory.

- [x] 1.6 Add the optional dev seed `app/db/seed/dev/seedWeaponMetaStats.ts` (factories only) wired in `app/db/seed/index.ts` so `pnpm run dev` shows data on `/weapon-meta`; verify `pnpm run seed` completes without raw-write lint violations.

## 2. Pure core logic

- [x] 2.1 Implement `app/features/weapon-meta/core/WeaponMeta.ts` (module JSDoc, exported JSDoc): `pickRate(picks, totalPicks)`, `winRate(wins, picks)`, `normalizePlacement(placement, participantCount)`, `averagePlacement(normalizedPlacements)`, `isBelowThreshold(sampleSize)`, tier distribution building and `buildSnapshotRows` merging grouped source rows (canonical weapon folding via `canonicalWeaponSplId`, ALL/4-mode slices, tier bucket mapping, build counts added separately); verify `core/WeaponMeta.test.ts` covers empty sample, 0 wins, null placements, threshold 29/30 boundary, distribution per tier vs ALL, untiered picks excluded from distribution, all-mode pooling and build count not affecting rates.

- [x] 2.2 Implement `app/features/weapon-meta/core/SkillBuckets.ts`: `tournamentTierToSkillBucket` (X..C mapping from `design.md` D3, null -> null) and `formatFromTeamSize` (2->2v2, 3->3v3, 4/null/undefined->4v4, others -> null); verify `core/SkillBuckets.test.ts` uses `test.each` tables for every tier number and team size.

- [x] 2.3 Implement `app/features/weapon-meta/core/TrendWindows.ts` (`snapshotDayStart`, `timeframeWindow` for week/month/season with current-or-latest-started season fallback, `trendWindow(timeframe, latestSnapshotAt)`) and `core/TrendSeries.ts` (normalize points ascending, cap series at `MAX_TREND_SERIES`, expose single-point detection); verify unit tests cover exact window boundary instants, off-season fallback, no-season case, 0/1/2+ points and 4 series truncated to 3.

- [x] 2.4 Implement `app/features/weapon-meta/core/ProfileMetaMatch.ts`: weighted match percentage (0-100, rounded) using per-weapon usage share and `pickRate / maxPickRate` relevance, `null` when player weapons or meta rows are empty; verify unit tests cover 100, 0, the 88 rounding case, weapon absent from meta and empty inputs.

- [x] 2.5 Implement `app/features/weapon-meta/core/UpcomingMeta.ts`: resolve tournament skill bucket (confirmed tier, else tentative tier when unstarted, else ALL), format from team size, fallback to ALL rows when the resolved bucket has none, omit tournaments with no rows, nearest 5 tournaments within the 30-day horizon, top 3 reliable weapons by pick rate; verify unit tests cover all precedence/fallback/horizon/1v1/empty branches.

## 3. Aggregation, cache and routine

- [x] 3.1 Add the SQL aggregation queries to `WeaponMetaRepository.server.ts` (`aggregateSendouQPicks`, `aggregateTournamentPicks` with window bounds per `design.md` D2 joins/filters and grouped sums); verify `WeaponMetaRepository.server.test.ts` using `SQMatchFactory` + `SQReportedWeaponFactory` (group tier bucket, map winner win/loss, unplayed map excluded, scanner `ingestedMatchId` excluded, lobby excluded, membership `createdAt <= match createdAt` not double counted) and `TournamentFactory.createPlayed`/`finalize` + `TournamentReportedWeaponFactory` (finalized only, test tournament excluded, win from `winnerTeamId`, normalized placement sums, tier number grouped, team size -> format, 1v1 excluded).

- [x] 3.2 Add read queries to `WeaponMetaRepository.server.ts`: `findLatestSnapshotAt`, `findOverview` (slice + threshold + sort by pickRate/winRate/English name), `findWeaponStat` (no threshold), `findWeaponSlices({ weaponId, timeframe, format })`, `findTrends` (window, threshold, ascending), `findFormatSlices` (ALL-mode season rows) and `findUpcomingTournaments({ from, to })` (unfinalized non-test tournaments with event dates in range); verify repository tests cover latest-snapshot filtering, threshold exclusion/inclusion, sorting orders and empty results.

- [x] 3.3 Implement `app/features/weapon-meta/core/WeaponMetaCache.server.ts` (`cachified` over shared `cache` with `weapon-meta:` keys, tracked key set, `clearWeaponMetaCache()`) exposing `findWeaponMetaOverview`, `findWeaponMetaDetail`, `findWeaponMetaTrends`, `findWeaponMetaComparison`, `findFormatMetaSlices`; verify tests prove a repeated read is served from cache, `clearWeaponMetaCache()` makes the next read observe a repository change, and `cache.clear()` / `refreshCaches()` covers the same entries.

- [x] 3.4 Implement `app/features/weapon-meta/core/WeaponMetaSnapshots.server.ts` (`computeWeaponMetaSnapshots({ now })`: snapshot day start, per-timeframe windows, aggregation + core rows + `BuildRepository.countAllPublicByWeaponId()` build counts, `replaceSnapshot`, retention delete, `clearWeaponMetaCache()`), add `app/routines/computeWeaponMetaStats.ts` and register `ComputeWeaponMetaStatsRoutine` in the `daily` array in `app/routines/list.server.ts`; verify `app/routines/computeWeaponMetaStats.test.ts` with fake timers covers all dimensions computed, re-run same day idempotent (same row count/values), next day keeps history, 180-day retention boundary, cache cleared and values recomputed after a new snapshot.

## 4. Public API

- [x] 4.1 Add `app/features/weapon-meta/weapon-meta-schemas.ts` with valibot schemas: slice query (defaults SZ/season/4v4/ALL), overview sort (`pickRate` default), trends required `weaponId`, comparison `weapons` (2-3 distinct valid main weapon ids); verify `weapon-meta-schemas.test.ts` covers defaults, invalid values, wrong weapon counts, duplicates and valid comma lists.

- [x] 4.2 Add the four route modules in `app/features/api-public/routes/` (`weapon-meta.overview.ts`, `weapon-meta.$weaponId.ts`, `weapon-meta.trends.ts`, `weapon-meta.comparison.ts`) using `Object.fromEntries(url.searchParams)` + valibot (400 `{ error: "Invalid query parameters" }`), `parseParams` for `$weaponId` (404), cached reads, and published response types in `app/features/api-public/schema.ts` with `/** GET /api/weapon-meta/... */` comments (use `{weaponId}` in the detail comment); register the four routes in `app/routes.ts` inside the api-public layout `prefix("/api", ...)` block; verify `pnpm run typecheck`.

- [x] 4.3 Add route unit tests (`weapon-meta.overview.test.ts`, `weapon-meta.$weaponId.test.ts`, `weapon-meta.trends.test.ts`, `weapon-meta.comparison.test.ts`) via `wrappedLoader`, asserting valid responses, filter/projection, sort orders, 400 on invalid parameters, 404 on unknown weapon id for the detail path, and 200 empty shapes with no snapshots; verify `pnpm run test:unit app/features/api-public/routes/weapon-meta.overview.test.ts` etc. pass.

- [x] 4.4 Extend `e2e/api-public.spec.ts`: add the four paths to the read-token `paths` list (with `weaponId`/`weapons` query values where required), match documented endpoints by pathname (`split("?")[0]`), and add explicit Bearer auth assertions (read token 200, missing token 401) plus filter/400/404 requests; verify `pnpm run test:e2e e2e/api-public.spec.ts` (or a targeted run with the e2e skill) passes.

## 5. Weapon meta UI pages

- [ ] 5.1 Create the `weapon-meta` i18n namespace (`locales/en/weapon-meta.json`), register it in `app/modules/i18n/resources.server.ts` and `resources.browser.ts`, and add `app/features/weapon-meta/weapon-meta-urls.ts` (`WEAPON_META_PAGE`, `weaponMetaPage()`, `weaponMetaWeaponPage(weaponId)`); verify with a unit test of the URL builders and `pnpm run typecheck`.

- [ ] 5.2 Add `app/features/weapon-meta/weapon-meta-search-params.ts` (`weaponMetaSearchParams` with mode/timeframe/format/skill `loader: true` and sort/order `loader: false`; `weaponMetaDetailSearchParams`) and its round-trip + garbage-decode test using `assertRoundTrips`/`assertDecodesToDefault`; verify `pnpm run test:unit app/features/weapon-meta/weapon-meta-search-params.test.ts` passes.

- [ ] 5.3 Extend `app/components/LineChart.tsx` to render a visible dot for any series with exactly one point and add `app/components/LineChart.browser.test.tsx` (or cover it through the feature chart browser test) asserting the dot is present and empty series are not passed; verify existing chart usages still typecheck (`pnpm run typecheck`).

- [ ] 5.4 Implement `app/features/weapon-meta/components/WeaponTrendChart.tsx` (no-data state for 0 points, max 3 series, single-point visible via `LineChart`) and the overview loader `loaders/weapon-meta.server.ts` (filters via search params, overview + top-3 trend series from cached reads); verify `loaders/weapon-meta.server.test.ts` covers defaults, filters, empty data and series cap.

- [ ] 5.5 Implement the overview route `routes/weapon-meta.tsx` + `components/WeaponMetaTable.tsx` (Table + sortable headers writing `sort`/`order`, mode `SendouChipRadioGroup`, timeframe/format/skill `SendouSelect`, `WeaponImage`, links to detail, empty state) and register `/weapon-meta` in `app/routes.ts`; verify with `routes/weapon-meta.browser.test.tsx` (mock loader) covering default order, sorting by name/winRate updating URL and rows, filter change updating URL and rows, invalid filter fallback and empty state, plus loader test.

- [ ] 5.6 Implement the detail loader `loaders/weapon-meta.$weaponId.server.ts` (weapon id validation/404, slices for modes x skills with `belowThreshold`, trend points, popular builds via `BuildRepository.findNewestBuildPerOwnerByWeaponId` + `popularBuilds`, weapon slug/builds link) and verify `loaders/weapon-meta.$weaponId.server.test.ts` covers 404, no-data weapon, low-sample flag, popular builds and analyzer targets.

- [ ] 5.7 Implement the detail route `routes/weapon-meta.$weaponId.tsx` + components (header, stats tables per mode and skill with low-sample marker, trend chart, popular builds with `PopularBuildCard`/analyzer link and empty state, timeframe/format/mode/skill filters) and register `/weapon-meta/:weaponId` in `app/routes.ts`; verify with `routes/weapon-meta.$weaponId.browser.test.tsx` covering tables, low-sample marker, filter changes, popular build analyzer link and no-data state.

## 6. Integrations on existing pages

- [ ] 6.1 Tournament info: extend `app/features/tournament/loaders/to.$id.info.server.ts` with `weaponMeta` (format from team size, tier/tentative/ALL bucket resolution, top 5 or empty for 1v1/no data), add `components/TournamentWeaponMetaCard.tsx`, render it in `to.$id.info.tsx` without touching existing markup/ids, and add `"weapon-meta"` to the route's `handle.i18n`; verify with a loader test (`to.$id.info.server.test.ts`) for format/tier/tentative/untiered/1v1/empty and a browser test of the card, and confirm existing tournament info e2e locators (`TournamentInfoPage`) are unchanged.

- [ ] 6.2 Profile seasons: extend `app/features/user-page/loaders/u.$identifier.seasons.server.ts` with `weaponMetaMatch` via `ProfileMetaMatch` + cached format slice, add `components/SeasonWeaponMetaMatchCard.tsx` rendered directly in `u.$identifier.seasons.tsx` (no changes to `user-page/core/widgets/portfolio.ts`, widget schemas or `Widget.tsx`), and add `"weapon-meta"` to the route's `handle.i18n`; verify with a seasons loader test (match data, hidden when no weapons/meta) and a card browser test, and run the existing widget tests (`app/features/user-page/core/widgets/portfolio.test.ts`, `user-page-schemas.test.ts`, `SelectedWidgetsEditor.browser.test.tsx`) unchanged.

- [ ] 6.3 Calendar: extend `app/features/calendar/loaders/calendar.server.ts` with `upcomingWeaponMeta` built from `findUpcomingTournaments` + `findFormatMetaSlices` + `UpcomingMeta` (confirmed/tentative/ALL resolution, nearest 5 in 30 days, 1v1/plain events excluded), add `components/UpcomingMetaPanel.tsx` with its own `data-testid="upcoming-meta-panel"` rendered between `FiltersBar` and the day columns in `calendar.tsx` without reusing `tournament-card`/`clock-header-time` ids, and add `"weapon-meta"` to the route's `handle.i18n`; verify with calendar loader tests (forecast cases, none without data), a panel browser test, and confirm existing calendar loader/browser behavior and event counts are unchanged.

## 7. Docs, changelog and final verification

- [ ] 7.1 Add `app/features/weapon-meta/README.md` describing the feature (data sources, formulas, tiers, API, pages, integrations) for the living docs; verify `pnpm run dev:docs`/docs build does not report broken links.

- [ ] 7.2 Add the changelog entry `changelog/2026-12-23-weapon-meta-analysis.md` (`type: feature`, `navItem: builds`, user-facing wording); verify it parses with `pnpm run test:unit app/features/changelog/core/entries.server.test.ts`.

- [ ] 7.3 Add an e2e spec `e2e/weapon-meta.spec.ts` + page object (`e2e/pages/weapon-meta/`) covering the overview page happy path (filters, sort, link to detail) and detail page (stats, popular builds link), so route coverage is captured for the new routes; verify `pnpm run test:e2e e2e/weapon-meta.spec.ts` passes.

- [ ] 7.4 Prepend Node 26 to `PATH`, run `pnpm run checks` and fix all failures (unit tests, typecheck, biome, knip production, CSS vars, unused translations); verify the command exits clean.

- [ ] 7.5 Run the browser tests for new/changed components (`pnpm run test:browser <files>`), then `pnpm run checks:push` (browser tests + docs build/typecheck) and `pnpm run docs:capture` to refresh `docs/site/visits.json` and `docs/site/api-examples.json`; verify `git status` shows only intended doc updates from capture.

## Workflow follow-up

- Archive the change after the implementation is reviewed and `pnpm run checks:push` passes.
