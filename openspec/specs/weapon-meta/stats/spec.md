# weapon-meta/stats Specification

## Purpose

Persists daily snapshots of weapon usage and performance across modes, formats, time windows and skill levels, computed from SendouQ and finalized tournament weapon reports plus public build counts, so trends and rankings can be read without live aggregation.

## Requirements

### Requirement: Weapon meta snapshot entity

Weapon meta stats SHALL be persisted as daily snapshots. Each row describes one weapon in one slice — mode (SZ, TC, RM, CB, plus an ALL aggregate pooling those modes), timeframe (week, month, season), format (4v4, 3v3, 2v2) and skill bucket — and stores pickRate, winRate, averagePlacement, sampleSize, tierDistribution, buildCount and the snapshot day.

#### Scenario: Snapshot row stores all dimensions and values
- **WHEN** a snapshot is computed for weapon 40, mode SZ, timeframe season, format 4v4, skill bucket ALL
- **THEN** the stored row carries that weapon, mode, timeframe, format, skill bucket, pickRate, winRate, averagePlacement, sampleSize, tierDistribution, buildCount and snapshot day

#### Scenario: Only ranked modes and supported formats are stored
- **WHEN** weapon reports come from a mode other than SZ, TC, RM or CB, or from a 1v1 tournament
- **THEN** those reports are excluded and no snapshot row is produced for them

#### Scenario: ALL mode pools ranked modes
- **WHEN** the ALL-mode snapshot row is computed
- **THEN** its pickRate, winRate, averagePlacement, sampleSize and tierDistribution are computed over the picks of SZ, TC, RM and CB together

#### Scenario: tierDistribution is stored as JSON counters
- **WHEN** a snapshot row is persisted
- **THEN** its tierDistribution is stored as a JSON object of non-negative integer counters keyed by SendouQ tier name

#### Scenario: Successive days keep separate snapshots
- **WHEN** snapshots are computed on two different UTC days
- **THEN** both days' rows exist and earlier snapshot rows are not overwritten

### Requirement: Weapon report sources

Snapshot values SHALL be computed only from weapon reports on SendouQ group matches and on finalized tournament matches. Scanner-ingested reports and lobby reports MUST be excluded, and unfinalized tournaments or maps without a recorded winner MUST NOT contribute picks.

#### Scenario: SendouQ and tournament reports contribute
- **WHEN** a weapon is reported on a played SendouQ group match map and on a played map of a finalized tournament match
- **THEN** both picks are counted in the corresponding slices

#### Scenario: Scanner and lobby reports are ignored
- **WHEN** weapon reports exist for a scanner-ingested match or a lobby set
- **THEN** they do not affect pickRate, winRate, averagePlacement or sampleSize

#### Scenario: Unfinalized tournaments are ignored
- **WHEN** a tournament is not finalized
- **THEN** weapon reports from its matches do not contribute picks

### Requirement: Pick rate and sample size

pickRate SHALL equal the weapon's picks divided by all weapon picks recorded in the same slice on the same snapshot day, as a fraction from 0 to 1. sampleSize SHALL equal the weapon's pick count in that slice.

#### Scenario: Share of all picks in the slice
- **WHEN** weapon 40 has 10 picks and all weapons in the slice have 40 picks
- **THEN** its pickRate is 0.25 and its sampleSize is 10

#### Scenario: Empty slice produces no rows
- **WHEN** the slice contains no weapon picks
- **THEN** no snapshot rows are produced for that slice and no division by zero occurs

#### Scenario: Pick rates in a slice sum to one
- **WHEN** all rows of a slice are inspected
- **THEN** their pickRate values sum to 1

### Requirement: Win rate definition

winRate SHALL equal the share of the weapon's counted maps in the slice that the reporting player's team won, for SendouQ and tournament maps alike. A weapon with picks but no wins has winRate 0; winRate is never null for an existing row.

#### Scenario: Map won by the reporting player's team
- **WHEN** the reporting player's team won a counted map
- **THEN** that map counts in both the win numerator and the denominator

#### Scenario: Zero wins
- **WHEN** a weapon has counted maps but none were won
- **THEN** winRate is 0, not null

#### Scenario: Maps without a winner are excluded
- **WHEN** a SendouQ map or tournament map has no recorded winner
- **THEN** it is excluded from both the win numerator and the denominator

### Requirement: Normalized tournament placement

averagePlacement SHALL be the mean of the normalized final placement of the reporting player's team across the slice's tournament picks, where normalized placement is the team's final placement divided by the number of teams in the tournament (lower is better). It MUST be null when the slice contains no tournament picks.

#### Scenario: Tournament placements are averaged
- **WHEN** tournament picks in the slice have normalized placements 0.1 and 0.3
- **THEN** averagePlacement is 0.2

#### Scenario: SendouQ-only slice has no placement
- **WHEN** the slice contains only SendouQ picks
- **THEN** averagePlacement is null

#### Scenario: Picks without a tournament result are skipped
- **WHEN** a tournament pick's player has no recorded tournament result
- **THEN** that pick does not contribute to averagePlacement but is still counted in sampleSize

### Requirement: Skill buckets and tournament tier mapping

Skill buckets SHALL be the SendouQ tiers LEVIATHAN, DIAMOND, PLATINUM, GOLD, SILVER, BRONZE, IRON plus ALL. SendouQ picks use the tier snapshotted on the reporting player's group with the top-half flag ignored. Tournament picks map tiers as X→LEVIATHAN, S+→DIAMOND, S→PLATINUM, A+→GOLD, A→GOLD, B+→SILVER, B→BRONZE, C+→IRON, C→IRON; untiered tournaments belong only to ALL.

#### Scenario: Tournament tier maps to a skill bucket
- **WHEN** a finalized tournament has tier X, S+, S, A+, A, B+, B, C+ or C
- **THEN** its picks are bucketed as LEVIATHAN, DIAMOND, PLATINUM, GOLD, GOLD, SILVER, BRONZE, IRON or IRON respectively

#### Scenario: Untiered tournament has no bucket
- **WHEN** a finalized tournament has no tier
- **THEN** its picks are counted in the ALL bucket and in no tier-specific bucket

#### Scenario: SendouQ plus flag is not a separate bucket
- **WHEN** a reporting player's group has tier GOLD with the plus flag set
- **THEN** the pick is counted in the GOLD bucket

#### Scenario: ALL bucket includes untiered picks
- **WHEN** the ALL bucket snapshot is computed
- **THEN** its sampleSize includes tournament picks from untiered tournaments

### Requirement: Tier distribution counters

tierDistribution SHALL be a JSON object of non-negative integer pick counts keyed by SendouQ tier name for the row's sample. Rows with a specific tier bucket SHALL count all their picks under that tier; ALL rows SHALL split picks across the tiers they map to, leaving out picks without a tier.

#### Scenario: Per-tier row counts its own tier
- **WHEN** a GOLD bucket row has sampleSize 12
- **THEN** its tierDistribution is `{ GOLD: 12 }` (keys with zero counts may be omitted)

#### Scenario: ALL row splits picks across tiers
- **WHEN** an ALL row's sample has 5 LEVIATHAN picks and 7 IRON picks
- **THEN** its tierDistribution counts 5 under LEVIATHAN and 7 under IRON

#### Scenario: Untiered picks are not in tierDistribution
- **WHEN** an ALL row includes tournament picks with no tier
- **THEN** those picks appear in sampleSize but under no key of tierDistribution

### Requirement: Minimum sample threshold

Stats with sampleSize below the minimum sample threshold (30) are unreliable: they MUST NOT appear in overview rankings, comparison results or trend series. The weapon detail MUST still expose them with their sampleSize and mark them as below the threshold.

#### Scenario: Below threshold is hidden from rankings
- **WHEN** a weapon has sampleSize 29 in a slice
- **THEN** it is absent from the overview ranking, comparison results and trend series

#### Scenario: Threshold boundary is reliable
- **WHEN** a weapon has sampleSize exactly 30 in a slice
- **THEN** it is included in rankings

#### Scenario: Detail exposes low-sample stats
- **WHEN** the weapon detail is requested for a weapon whose slice has sampleSize 10
- **THEN** the slice is returned with its sampleSize and marked below the threshold

### Requirement: Public build count is stored separately

buildCount SHALL equal the number of public builds for the weapon (using the canonical weapon id) at snapshot time. Builds MUST NOT contribute to pickRate, winRate, averagePlacement or sampleSize.

#### Scenario: Build count matches public builds
- **WHEN** a weapon has public builds at snapshot time
- **THEN** buildCount equals the public build count for its canonical weapon id

#### Scenario: Builds do not change match stats
- **WHEN** new public builds are created for a weapon without new weapon reports
- **THEN** buildCount increases and pickRate, winRate, averagePlacement and sampleSize stay unchanged

### Requirement: Timeframe windows

The week timeframe SHALL cover picks whose SendouQ match was created or whose tournament started within the 7 UTC days ending with the snapshot day (inclusive); month SHALL cover the 30 UTC days ending with it; season SHALL cover the reporting date range of the season current on the snapshot day, or of the latest season that has started when none is current. When no season has started, no season rows are produced.

#### Scenario: Picks on the window boundary
- **WHEN** a match or tournament falls at the first instant of a week window
- **THEN** its picks are included in the week snapshot; one second before the window is excluded

#### Scenario: Off-season snapshot uses the latest started season
- **WHEN** the snapshot day is not inside any season but an earlier season has started
- **THEN** season rows use that latest started season's reporting range

#### Scenario: No season started yet
- **WHEN** the snapshot day is before the first season start
- **THEN** no season timeframe rows are produced

### Requirement: Idempotent daily computation

A daily routine SHALL compute snapshots for every mode, format, skill bucket and timeframe. Re-running the routine on the same UTC day MUST replace that day's snapshot rows so the history holds at most one snapshot per day and identical values.

#### Scenario: Routine computes every dimension
- **WHEN** the routine runs on a snapshot day
- **THEN** rows exist for each of SZ, TC, RM, CB and their ALL aggregate, each of 4v4, 3v3, 2v2, skill buckets ALL plus the tiers with data, and each timeframe week, month, season

#### Scenario: Re-running on the same day replaces the snapshot
- **WHEN** the routine runs twice on the same UTC day
- **THEN** the number of rows for that snapshot day is unchanged and values are identical

#### Scenario: Running on a new day keeps history
- **WHEN** the routine runs on the next UTC day
- **THEN** rows for the previous snapshot day remain and new rows exist for the new day

### Requirement: Snapshot history retention

Snapshots from earlier days SHALL be kept so trends can be read. When the routine runs it MUST remove snapshot days older than the retention window of 180 days.

#### Scenario: Snapshot inside the retention window is kept
- **WHEN** a snapshot day is 180 days before the current snapshot day
- **THEN** its rows are kept

#### Scenario: Snapshot older than the retention window is removed
- **WHEN** snapshot rows exist for a day more than 180 days before the current snapshot day
- **THEN** those rows are deleted when the routine runs

### Requirement: Read caching and invalidation

Reads of weapon meta stats SHALL be served through the shared in-process cache. A routine run MUST invalidate cached results so later reads reflect the new snapshot, and the application's standard cache refresh MUST clear them as well.

#### Scenario: Cached read serves repeated requests
- **WHEN** the same filtered stats are read twice with no snapshot change and no cache refresh
- **THEN** the cached result is returned

#### Scenario: Routine run invalidates the cache
- **WHEN** a routine run writes a new snapshot and the next read asks for the same filters
- **THEN** the read returns the new snapshot's values

#### Scenario: Standard cache refresh clears meta cache entries
- **WHEN** the application's cache refresh runs and stats are read again
- **THEN** the read goes to the database and returns current values
