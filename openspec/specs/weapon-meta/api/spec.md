# weapon-meta/api Specification

## Purpose

Exposes the persisted weapon meta as read-only public HTTP endpoints with the application's standard Bearer token authentication, shared slice filters, sorting and explicit validation errors for external consumers.

## Requirements

### Requirement: Public API authentication and routing

The four weapon meta endpoints SHALL live under the existing public API route layout so they inherit its Bearer token authentication and CORS behavior: requests without an Authorization header or with an unknown token get 401, banned users get 403, read tokens can call the GET endpoints, and OPTIONS preflight returns 204 with CORS headers.

#### Scenario: Request without a token is rejected
- **WHEN** `GET /api/weapon-meta/overview` is called without an Authorization header
- **THEN** the response is 401

#### Scenario: Read token is accepted
- **WHEN** any of the four endpoints is called with a valid read Bearer token
- **THEN** the response is 200

#### Scenario: Preflight carries CORS headers
- **WHEN** an OPTIONS request is sent to a weapon meta endpoint
- **THEN** the response is 204 with the public API CORS headers

### Requirement: Shared slice filters and defaults

All weapon meta endpoints SHALL accept the slice query parameters `mode` (SZ, TC, RM, CB; default SZ), `timeframe` (week, month, season; default season), `format` (4v4, 3v3, 2v2; default 4v4) and `skill` (ALL, LEVIATHAN, DIAMOND, PLATINUM, GOLD, SILVER, BRONZE, IRON; default ALL). Omitted parameters take their defaults; unknown extra parameters are ignored.

#### Scenario: Defaults apply when parameters are omitted
- **WHEN** `GET /api/weapon-meta/overview` is called with no query string
- **THEN** the response reflects the slice mode SZ, timeframe season, format 4v4, skill ALL

#### Scenario: Explicit filters narrow the slice
- **WHEN** the overview is requested with `mode=TC&timeframe=week&format=3v3&skill=GOLD`
- **THEN** only stats of that slice are returned

#### Scenario: Unknown parameters are ignored
- **WHEN** a request includes an unsupported query parameter name
- **THEN** the response is 200 and the known parameters still apply

### Requirement: Query and path validation errors

Query parameter values outside their allowed sets SHALL yield 400 with a JSON error body. The `{weaponId}` path parameter of the weapon detail endpoint MUST be a valid main weapon id, otherwise the response is 404.

#### Scenario: Invalid mode value
- **WHEN** the overview is requested with `mode=TW`
- **THEN** the response is 400 with an error message

#### Scenario: Invalid timeframe or skill value
- **WHEN** `timeframe=year` or `skill=MASTER` is supplied
- **THEN** the response is 400 with an error message

#### Scenario: Unknown weapon in the path
- **WHEN** `GET /api/weapon-meta/99999` or a non-weapon value is requested
- **THEN** the response is 404

### Requirement: Overview endpoint

`GET /api/weapon-meta/overview` SHALL return the latest snapshot's rows for the selected slice: one entry per reliable weapon with weaponId, pickRate, winRate, averagePlacement, sampleSize, tierDistribution and buildCount. When no snapshot or no reliable row exists it MUST return 200 with an empty weapon list.

#### Scenario: Returns ranked weapon rows
- **WHEN** the latest snapshot has reliable rows for the slice
- **THEN** the response contains `{ snapshotAt, weapons: [...] }` with one entry per weapon, excluding weapons below the minimum sample threshold

#### Scenario: Empty data still succeeds
- **WHEN** no snapshot exists yet
- **THEN** the response is 200 with an empty weapons list

### Requirement: Overview sorting

The overview SHALL accept a `sort` parameter with values `pickRate` (default), `winRate` and `name`. `pickRate` and `winRate` sort descending; `name` sorts alphabetically by English weapon name ascending.

#### Scenario: Default sort by pick rate
- **WHEN** `sort` is omitted
- **THEN** weapons are ordered by pickRate from highest to lowest

#### Scenario: Sort by win rate
- **WHEN** `sort=winRate` is requested
- **THEN** weapons are ordered by winRate from highest to lowest

#### Scenario: Sort by name
- **WHEN** `sort=name` is requested
- **THEN** weapons are ordered alphabetically by English weapon name ascending

#### Scenario: Invalid sort value
- **WHEN** `sort=popularity` is requested
- **THEN** the response is 400

### Requirement: Weapon detail endpoint

`GET /api/weapon-meta/{weaponId}` SHALL return the requested weapon's stat row for the selected slice from the latest snapshot, including sampleSize and a flag marking rows below the minimum sample threshold. A valid weapon without data for the slice MUST return 200 with a null stat.

#### Scenario: Detail returns the weapon's stat
- **WHEN** the weapon has a reliable row in the slice
- **THEN** the response contains `{ weaponId, snapshotAt, stat }` with the same fields as overview and `belowThreshold: false`

#### Scenario: Low sample stat is flagged
- **WHEN** the weapon's slice has sampleSize below the threshold
- **THEN** the response is 200, stat is present with its sampleSize and `belowThreshold: true`

#### Scenario: Weapon without data
- **WHEN** a valid weapon id has no row in the slice
- **THEN** the response is 200 with `stat: null`

### Requirement: Trends endpoint

`GET /api/weapon-meta/trends` SHALL accept a required `weaponId` query parameter plus the shared slice filters and return the weapon's snapshot points ordered ascending by snapshot day, each with snapshotAt, pickRate, winRate, averagePlacement and sampleSize. Points below the minimum sample threshold MUST be omitted; the point list MAY contain zero or one point.

#### Scenario: Returns ordered trend points
- **WHEN** the weapon has reliable rows on several snapshot days within the window
- **THEN** the response is `{ weaponId, points: [...] }` ordered oldest to newest

#### Scenario: Single point is allowed
- **WHEN** the weapon has reliable data on only one snapshot day in the window
- **THEN** the response contains exactly one point

#### Scenario: Missing or invalid weaponId query parameter
- **WHEN** `weaponId` is absent or not a valid weapon id
- **THEN** the response is 400

#### Scenario: Trend window follows the timeframe
- **WHEN** `timeframe=week` vs `timeframe=month` vs `timeframe=season` is requested
- **THEN** points cover the snapshot days of the 7-day window, the 30-day window, or the latest snapshot's season reporting range respectively

### Requirement: Comparison endpoint

`GET /api/weapon-meta/comparison` SHALL accept a required `weapons` query parameter with 2 to 3 comma-separated distinct weapon ids plus the shared slice filters, and return, in the requested order, each weapon's current stat and trend points.

#### Scenario: Compares two or three weapons
- **WHEN** `weapons=40,41,80` is requested
- **THEN** the response lists the three weapons in that order with each weapon's `stat` (or null) and trend points

#### Scenario: Too few or too many weapons
- **WHEN** `weapons` lists one weapon, four weapons, or repeats an id
- **THEN** the response is 400

#### Scenario: Invalid weapon id in the list
- **WHEN** `weapons=40,99999` is requested
- **THEN** the response is 400

### Requirement: Latest snapshot semantics

Overview, detail and comparison SHALL read only the latest snapshot day. Trends SHALL read all snapshot days within the timeframe's window. When no snapshot exists every endpoint MUST still answer 200 with empty data.

#### Scenario: Multiple snapshot days exist
- **WHEN** snapshots exist for two days
- **THEN** overview, detail and comparison reflect the later day while trends include both days

#### Scenario: All endpoints respond without snapshots
- **WHEN** the stats table is empty
- **THEN** overview returns an empty list, detail returns a null stat, trends return an empty point list and comparison returns entries with null stat and empty trend

### Requirement: Published API documentation

Each endpoint's response SHALL be published as a typed API schema entry annotated with its method and path, and each endpoint MUST be callable with a read token by the public API end-to-end test list so documentation examples stay generated and current.

#### Scenario: Endpoints are listed as documented read endpoints
- **WHEN** the public API end-to-end suite runs against the seeded app
- **THEN** all four weapon meta GET endpoints respond 200 to a read token and their responses are recorded for the API examples

#### Scenario: Schema comments match endpoint paths
- **WHEN** the living docs extract endpoints from the public API schema
- **THEN** each weapon meta response type is preceded by a comment naming the GET path, using `{weaponId}` for the path parameter
