# weapon-meta/integrations Specification

## Purpose

Surfaces weapon meta insights inside existing pages: a meta card on the tournament info page, a player's weapon preferences match card on their season page and an "Upcoming meta" forecast panel on the events calendar.

## Requirements

### Requirement: Tournament info weapon meta card

The tournament info page SHALL show a weapon meta card for the tournament's format listing the top reliable weapons by pick rate from the latest season snapshot's ALL-mode slice, with each weapon linking to its detail page. The format SHALL be derived from the tournament's team size (2→2v2, 3→3v3, 4→4v4); 1v1 tournaments and slices without reliable data MUST NOT render the card.

#### Scenario: Card uses the tournament format
- **WHEN** a 3v3 tournament's info page is opened
- **THEN** the card lists top weapons from the 3v3 ALL-mode slice of the tournament's skill bucket

#### Scenario: 1v1 tournament omits the card
- **WHEN** a 1v1 tournament's info page is opened
- **THEN** no weapon meta card is rendered

#### Scenario: No reliable data omits the card
- **WHEN** the latest snapshot has no reliable rows for the resolved slice
- **THEN** the card is not rendered and the rest of the info page renders normally

#### Scenario: Weapons link to detail pages
- **WHEN** the card renders weapons
- **THEN** each weapon links to `/weapon-meta/:weaponId`

### Requirement: Tournament skill bucket resolution

The tournament meta card SHALL bucket the tournament by its confirmed tier mapped to a SendouQ tier bucket. When the tournament has no confirmed tier and has not started, its tentative tier MUST be used instead. When neither maps to a bucket (untiered or no tier information), the ALL skill bucket MUST be used.

#### Scenario: Confirmed tier wins
- **WHEN** the tournament has a confirmed tier and a tentative tier
- **THEN** the card uses the bucket mapped from the confirmed tier

#### Scenario: Tentative tier for unstarted tournaments
- **WHEN** an unstarted tournament has no confirmed tier but has a tentative tier
- **THEN** the card uses the bucket mapped from the tentative tier

#### Scenario: Untiered tournament falls back to ALL
- **WHEN** the tournament has neither a confirmed nor a tentative tier
- **THEN** the card uses the ALL skill bucket

### Requirement: Player preferences vs meta card

The user's season page (`/u/:identifier/seasons`) SHALL show a card comparing the player's most reported weapons of the viewed season against the current meta (season timeframe, 4v4 format, ALL skill bucket, ALL modes) for the latest snapshot. The card MUST show a match percentage and the player's weapons with their usage share and meta pick rate and win rate, and MUST be hidden when the player has no reported weapons in the season or the meta slice has no reliable rows.

#### Scenario: Card shows the match percentage
- **WHEN** the player has reported weapons in the season and the meta slice has reliable rows
- **THEN** the card shows the match percentage and each weapon's usage share and meta stats

#### Scenario: Player without reports
- **WHEN** the player has no reported weapons in the viewed season
- **THEN** the card is not rendered

#### Scenario: Empty meta
- **WHEN** the season meta slice has no reliable rows
- **THEN** the card is not rendered

### Requirement: Preferences match calculation

The match percentage SHALL be the weighted average, rounded to a whole number from 0 to 100, of each reported weapon's relevance weighted by its usage share in the player's season reports; a weapon's relevance is its pick rate in the meta slice divided by the highest pick rate in that slice, or 0 when the weapon is absent from the slice.

#### Scenario: Only top meta weapons used
- **WHEN** all of the player's picks are of the highest pick rate weapon in the slice
- **THEN** the match percentage is 100

#### Scenario: Only weapons absent from the meta
- **WHEN** none of the player's weapons appear in the reliable meta slice
- **THEN** the match percentage is 0

#### Scenario: Weighted average across weapons
- **WHEN** the player uses two weapons with usage shares 0.75 and 0.25 whose relevances are 1 and 0.5
- **THEN** the match percentage is 88 (rounded from 87.5)

### Requirement: Profile widgets remain unchanged

The preferences card SHALL be rendered directly on the season page and MUST NOT be added to the profile widget registry, default widget lists or widget settings schemas; existing profile widget behavior and widget tests MUST remain unchanged.

#### Scenario: Widget registry is untouched
- **WHEN** the profile widget registry, default widget list and widget edit schema are inspected
- **THEN** they contain the same widgets as before this change

#### Scenario: Season page still renders existing sections
- **WHEN** the season page is rendered with the new card
- **THEN** the existing season overview sections and results list still render

### Requirement: Calendar upcoming meta panel

The calendar page (`/calendar`) SHALL show an "Upcoming meta" panel with predicted top weapons (up to three, by pick rate) for upcoming tournaments starting within the next 30 days, nearest first and capped at five tournaments, based on the latest snapshot's season ALL-mode slice for the tournament's format and resolved skill bucket. Tournaments of unsupported formats (1v1) and plain calendar events without a tournament MUST NOT be listed.

#### Scenario: Upcoming tournaments get a prediction
- **WHEN** a 4v4 tournament starts in 10 days
- **THEN** the panel lists it with its top predicted weapons from the 4v4 ALL-mode slice

#### Scenario: At most five tournaments are listed
- **WHEN** more than five tournaments start within the next 30 days
- **THEN** the panel lists only the five nearest by start time

#### Scenario: Horizon filters tournaments
- **WHEN** a tournament starts more than 30 days from now or has already started
- **THEN** it is not listed in the panel

#### Scenario: 1v1 tournaments and plain events are excluded
- **WHEN** an upcoming event is a 1v1 tournament or a calendar event without a tournament
- **THEN** it is not listed in the panel

#### Scenario: Results are ordered by pick rate and reliable only
- **WHEN** the panel renders predictions
- **THEN** weapons are ordered by pick rate and weapons below the minimum sample threshold are omitted

### Requirement: Upcoming meta skill resolution and fallback

The panel SHALL resolve each tournament's skill bucket from its confirmed tier, else its tentative tier for unstarted tournaments, else ALL. When the resolved bucket has no reliable rows for the tournament's format, the ALL bucket MUST be used; when ALL also has no reliable rows the tournament MUST be omitted from the panel.

#### Scenario: Confirmed tier preferred over tentative
- **WHEN** a tournament has both a confirmed and a tentative tier
- **THEN** the prediction uses the bucket of the confirmed tier

#### Scenario: Missing bucket data falls back to ALL
- **WHEN** the resolved bucket has no reliable rows for the format but ALL does
- **THEN** the prediction uses the ALL bucket rows

#### Scenario: No data at all omits the tournament
- **WHEN** neither the resolved bucket nor ALL has reliable rows for the format
- **THEN** the tournament is omitted

### Requirement: Calendar panel does not alter event rendering

The "Upcoming meta" panel SHALL be rendered outside the day columns' event cards and MUST NOT change the existing event rendering, event counts, or existing test identifiers used by the calendar page; the panel MUST be hidden when there are no upcoming tournaments or no snapshot data.

#### Scenario: Event columns are unchanged
- **WHEN** the panel is shown on the calendar page
- **THEN** the day columns list the same event cards with the same counts as before and the panel uses its own identifiers

#### Scenario: Panel hidden without data
- **WHEN** there are no upcoming tournaments or no snapshots exist
- **THEN** the panel is not rendered

### Requirement: Existing tournament info page preserved

Adding the meta card MUST NOT remove, rename or duplicate the tournament info page's existing header, fact cards, registration actions or description content.

#### Scenario: Existing elements still render
- **WHEN** the tournament info page is rendered with the meta card
- **THEN** the header, format/mode/tier fact cards, actions and description are still present
