# weapon-meta/ui Specification

## Purpose

Lets visitors browse the current weapon meta on a dedicated page, filter and sort it, and inspect a single weapon's stats, popularity trends, popular builds and a Build Analyzer hand-off.

## Requirements

### Requirement: Weapon meta overview page

The page `/weapon-meta` SHALL show the current meta for the selected slice as a table with one row per reliable weapon: the weapon's image and localized name linked to its detail page, pick rate, win rate, average placement (shown as empty when null), sample size and public build count.

#### Scenario: Overview lists reliable weapons
- **WHEN** `/weapon-meta` is opened with default filters
- **THEN** the table lists the reliable weapons of the default slice with their image, localized name, pick rate, win rate, average placement, sample size and build count

#### Scenario: Low-sample weapons are not listed
- **WHEN** a weapon's sample size in the slice is below the minimum sample threshold
- **THEN** it does not appear in the overview table

#### Scenario: Empty slice shows a message
- **WHEN** the selected slice has no reliable weapons
- **THEN** the page shows an explanatory empty state instead of an empty table

### Requirement: Overview filters stored in the URL

The overview SHALL offer filters for mode (SZ, TC, RM, CB), timeframe (week, month, season), format (4v4, 3v3, 2v2) and skill level (ALL plus LEVIATHAN through IRON). Filter selection MUST be stored in the URL search parameters, use the same defaults as the public API (SZ, season, 4v4, ALL), omit defaults from the URL, and decode invalid or missing values to the defaults without failing.

#### Scenario: Changing a filter updates the table and the URL
- **WHEN** the user selects mode TC
- **THEN** the table shows TC rows and the URL carries the mode parameter

#### Scenario: Defaults are not written to the URL
- **WHEN** the page is opened with default filters
- **THEN** the URL contains none of the default filter parameters

#### Scenario: Invalid filter value falls back to default
- **WHEN** the page is opened with an unsupported mode value in the URL
- **THEN** the page renders the default slice instead of erroring

#### Scenario: Filter state survives reload and back navigation
- **WHEN** a filter is set and the page is reloaded or navigated back to
- **THEN** the same slice is shown

### Requirement: Overview sorting

The overview SHALL support sorting by pick rate, win rate and localized weapon name in ascending and descending order, defaulting to pick rate descending. The active sort and direction MUST be stored in the URL search parameters and clicking a column header MUST cycle its direction.

#### Scenario: Default sort
- **WHEN** the overview is opened without sort parameters
- **THEN** rows are ordered by pick rate descending

#### Scenario: Sort by win rate
- **WHEN** the user activates win rate sorting
- **THEN** rows are ordered by win rate in the selected direction and the URL records the sort

#### Scenario: Sort by localized name
- **WHEN** the user sorts by name in a non-English language
- **THEN** rows are ordered by the weapon's localized name

### Requirement: Overview popularity trend chart

The overview SHALL show a chart of pick rate over time for the top weapons of the current slice, using the existing line chart component. The chart MUST render at most 3 series with distinct colors, MUST handle a single-point series visibly (for example a point marker or single-value summary) instead of an invisible line, and MUST show a no-data state when there are no points.

#### Scenario: At most three series are charted
- **WHEN** the slice has more than three reliable weapons
- **THEN** the trend chart plots at most the top three weapons by pick rate

#### Scenario: Single trend point is visible
- **WHEN** a weapon's trend has only one snapshot point
- **THEN** the chart renders that point visibly rather than an empty line

#### Scenario: No trend points
- **WHEN** the slice has no trend data
- **THEN** the chart area shows a no-data message and does not crash

### Requirement: Weapon detail page route and empty states

The page `/weapon-meta/:weaponId` SHALL show details for a valid main weapon id and respond with a not-found page for an unknown or invalid weapon id. A valid weapon without meta data MUST still render the page with its header and a no-data state for stats.

#### Scenario: Unknown weapon id shows not found
- **WHEN** `/weapon-meta/99999` is opened
- **THEN** the route returns a 404

#### Scenario: Known weapon without stats
- **WHEN** a valid weapon has no snapshot rows
- **THEN** the page renders its header and a no-data state for stats and charts

### Requirement: Weapon detail stats tables

The weapon detail SHALL show the weapon's stats per mode and per skill bucket for the selected timeframe and format, with pick rate, win rate, average placement, sample size and tier distribution. Slices below the minimum sample threshold MUST be marked as low sample instead of hidden.

#### Scenario: Tables break stats down by mode and skill
- **WHEN** the detail page is opened with timeframe season and format 4v4
- **THEN** rows are shown for the weapon's modes and skill buckets with their stats

#### Scenario: Low sample slice is marked
- **WHEN** a slice has a sample size below the threshold
- **THEN** the slice is shown with a low-sample marker and its sample size

#### Scenario: Timeframe and format filters change the tables
- **WHEN** the user switches the timeframe or format filter
- **THEN** the tables show the corresponding slices

### Requirement: Weapon detail trend charts

The weapon detail SHALL show charts of the weapon's pick rate and win rate over time for the selected timeframe, with the same single-point and no-data handling as the overview chart.

#### Scenario: Trend chart for the weapon
- **WHEN** the weapon has trend points in the selected timeframe
- **THEN** the chart plots them ordered from oldest to newest

#### Scenario: Single point or no points
- **WHEN** the weapon has one point or none
- **THEN** the chart renders the single point visibly or shows a no-data state respectively

### Requirement: Popular builds and Build Analyzer hand-off

The weapon detail SHALL list the weapon's popular public builds using the same popular-builds logic as the build stats pages, each linking to its build page and to the Build Analyzer pre-filled with that build's weapon and abilities. When the weapon has no public builds the section MUST show an empty state linking to the weapon's builds page.

#### Scenario: Popular builds are listed
- **WHEN** the weapon has public builds matching the popular-builds criteria
- **THEN** the section lists them and each build links to the Build Analyzer with its weapon and abilities

#### Scenario: No public builds
- **WHEN** the weapon has no public builds
- **THEN** the section shows an empty state with a link to the weapon's builds page

### Requirement: Existing assets, localization and page metadata

The weapon meta pages SHALL render all text through i18next using the weapon-meta namespace (weapon and mode names from existing namespaces), SHALL use existing shared image components and bundled icons only without new external static asset URLs, and SHALL provide localized page titles and descriptions.

#### Scenario: Translations are used
- **WHEN** the pages are rendered in a non-English language
- **THEN** labels, headings and states come from translations with English fallbacks for missing keys

#### Scenario: No new external assets
- **WHEN** the weapon meta pages render
- **THEN** weapon and mode imagery is loaded through the existing image components and icons come from the existing bundled sets
