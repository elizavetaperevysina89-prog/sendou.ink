# Weapon meta

The weapon meta feature aggregates weapon reports from SendouQ group matches and finalized tournament matches into daily snapshots, then serves them through cached reads, a public API, two pages and three integrations on existing pages.

## Data sources

- **SendouQ**: `ReportedWeapon` rows on confirmed `GroupMatch` maps with a winner, excluding scanner-ingested reports and lobbies. A player's skill bucket comes from their group's `Group.tierName` (the plus flag is ignored). SendouQ is always 4v4.
- **Tournaments**: `ReportedWeapon` rows joined to `TournamentMatchGameResult` and its participants, only for finalized, non-test tournaments and maps with a winner. Tournament tiers map to skill buckets (`X`→`LEVIATHAN`, `S+`→`DIAMOND`, `S`→`PLATINUM`, `A+`/`A`→`GOLD`, `B+`→`SILVER`, `B`→`BRONZE`, `C+`/`C`→`IRON`), and the format comes from the tournament's team size (`4`→4v4, `3`→3v3, `2`→2v2).
- **Builds**: `BuildRepository.countAllPublicByWeaponId()` supplies `buildCount` per canonical weapon. Builds never affect pick rate, win rate, placement or sample size.

## Snapshot rows

`WeaponMetaStats` holds one row per snapshot day × weapon × mode × timeframe × format × skill bucket. Modes are the four ranked modes plus an `ALL` aggregate pooling them, timeframes are `week`, `month` and `season`, and skill buckets are `ALL` plus the SendouQ tiers.

- `pickRate` is the weapon's picks divided by all picks in the same slice; `winRate` is wins divided by picks.
- `averagePlacement` is the mean of tournament placements divided by participant count, `null` when the slice has no tournament placements.
- `tierDistribution` counts picks per SendouQ tier; untiered picks count in `ALL` but not in any tier key.
- Slices with `sampleSize` below 30 are kept (detail pages show them with a low-sample marker) but excluded from rankings, trends, comparison and integrations.

The daily `ComputeWeaponMetaStats` routine computes the day's snapshots for every dimension, replaces that day's rows, prunes days older than 180 days and clears the read cache. Week and month windows end with the snapshot UTC day; season uses the current (or latest started) season's reporting range.

## Pages and integrations

- `/weapon-meta` lists a slice's reliable weapons with sorting, mode/timeframe/format/skill filters in the URL and a pick-rate trend chart of the top three weapons.
- `/weapon-meta/:weaponId` shows the weapon's stats per mode and skill, pick-rate and win-rate trends, and popular public builds linking to the Build Analyzer.
- Tournament info pages show the format's top reliable weapons for the tournament's resolved skill bucket.
- User season pages show how a player's reported weapons line up with the current 4v4 ALL-skill meta.
- The calendar shows an "Upcoming meta" forecast for the next five tournaments within 30 days, falling back from a tournament's resolved bucket to `ALL`.

## API

Four read endpoints live under the public API layout and accept `mode`, `timeframe`, `format` and `skill` filters: `GET /api/weapon-meta/overview` (adds `sort`), `GET /api/weapon-meta/{weaponId}`, `GET /api/weapon-meta/trends?weaponId=` and `GET /api/weapon-meta/comparison?weapons=` (2–3 distinct weapon ids).

## Where to start reading

`WeaponMetaRepository.server.ts` aggregates and persists snapshots; `core/WeaponMeta.ts` holds the formulas and snapshot row merge; `core/WeaponMetaSnapshots.server.ts` computes the daily snapshots; `core/WeaponMetaCache.server.ts` wraps cached reads; `core/UpcomingMeta.ts` and `core/ProfileMetaMatch.ts` implement the forecast and season comparison. Pages live in `routes/` and `components/`, with filter state in `weapon-meta-search-params.ts`.
