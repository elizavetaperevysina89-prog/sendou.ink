## Environment (Windows / PowerShell)

- Host: Windows, shell: PowerShell 5.1. Commands below are written for PowerShell, not bash.
- Package manager: pnpm `11.0.9` (`packageManager` in `package.json`). Project type: ESM (`"type": "module"`).
- **Node.js 20 is NOT supported.** The app uses `node:sqlite` (`app/db/node-sqlite-dialect.ts`) and `fs.globSync` (`vitest.unit.config.ts`), so Node 20 fails before the first test with `No such built-in module: node:sqlite` and `fs.globSync is not a function`. Use the version pinned in `.nvmrc` (`26`, README says Node.js v24+; CI uses `.nvmrc`). Node `26.15.0` was installed on this machine with `pnpm env use --global 26` into `%LOCALAPPDATA%\pnpm\bin`, but that directory is not in the default `PATH`; prepend it in every shell session (or add it permanently to the PowerShell profile):
  ```powershell
  $env:PATH = "$env:LOCALAPPDATA\pnpm\bin;$env:PATH"
  node --version  # must be v26.x (or at least v24)
  ```
- On a fresh machine run `pnpm install`, then `pnpm exec playwright install chromium` before browser/E2E tests.
- Optional Windows performance tip (from README): add the repo and `$(pnpm store path)` to Windows Defender exclusions, or keep the repo on a Dev Drive.

## General

- only rarely use comments, prefer descriptive variable and function names (leave existing comments as is).
- if you encounter an existing TODO or xxx comment assume it is there for a reason and do not remove it unless you specifically addressed what the comment is about
- when a comment is needed, brevity is the key, less is more
- task is not considered completely until `pnpm run checks` passes
- the browser tests and the docs site build are left out of `checks` and run before a push (`pnpm run checks:push`): when a change touches a component with a `*.browser.test.tsx` run that file (`pnpm run test:browser <file>`), and when it touches the docs site or what the living docs read from the code run `pnpm run checks:push`
- normal file structure has constants at the top immediately followed by the main function body of the file. Helpers are used to structure the code and they are at the bottom of the file (main implementation first, at the top of the file)
- note: any formatting issue (such as tabs vs. spaces) can be resolved by running the `pnpm run biome:fix` command
- typical way to structure pure logic is into Modules divided by logical domains which are imported with the "* as Module" import and then used like so "Module.foo()". A module file starts with a JSDoc block above its imports explaining what the module is about as a whole (see `app/features/scrims/core/Scrim.ts`), and its exported functions always need JSDoc.
- non-exported functions typically do not need JSDoc or at least it can be kept short
- more topic docs live in `docs/site/src/content/docs/dev/` — notably [architecture.mdx](./docs/site/src/content/docs/dev/architecture.mdx) (feature folder layout), [request-flow.mdx](./docs/site/src/content/docs/dev/request-flow.mdx) (one request followed through every layer), [permissions.mdx](./docs/site/src/content/docs/dev/permissions.mdx) (authorization: global roles via `requireRole()`/`useHasRole()`, per-object `permissions` computed in repositories) and [overlays.mdx](./docs/site/src/content/docs/dev/overlays.mdx) (popovers, menus, selects and dialogs: the floating layer, scroll lock and mobile keyboard handling)

## Documentation and comments

- Code comments are rare: prefer descriptive names; only add a comment when the reason or constraint is not obvious from the code. Keep existing comments and TODOs unless the task specifically resolves them.
- Pure logic modules live in `core/` and start with a file-level JSDoc block above the imports explaining the module's domain as a whole (see `app/features/scrims/core/Scrim.ts`). Every exported function of a module needs JSDoc describing its behavior (and non-obvious parameters); non-exported helpers usually need none or only a short one.
- Structure files with constants at the top, the main implementation next, and helpers at the bottom. Put types/constants first, read functions, write functions, then private helpers in repositories.
- An export that exists only for tests still fails production `knip` unless its JSDoc contains `@internal` (on its own line: `/** @internal */`, or ` * @internal` as the last line of a multi-line block).
- Feature-level docs live in the feature's `README.md`; the docs site lives in `docs/site/src/content/docs/` (Astro Starlight). Living docs are generated from core modules, e2e specs, and routes; run `pnpm run checks:push` when touching the docs site or what living docs read from code.
- Keep database schema documentation in `app/db/tables.ts` JSDoc; the DB tables reference is generated from it. Add a changelog entry only for user-facing changes (see Changelog below).

## Project layout and architecture

- Feature folders live under `app/features/<feature>/`: `actions/` (per-route actions), `components/`, `core/` (pure logic modules), `data/`, `loaders/`, `routes/`, `FeatureRepository.server.ts`, `feature-constants.ts`, `feature-hooks.ts`, `feature-schemas.ts`, `feature-search-params.ts`, `feature-persisted.ts`, `feature-types.ts`, `feature-urls.ts`, `feature-utils.ts`, `tests/` (shared fixtures), and a matching `Component.module.css`. See [architecture.mdx](./docs/site/src/content/docs/dev/architecture.mdx) and [request-flow.mdx](./docs/site/src/content/docs/dev/request-flow.mdx).
- Shared code: `app/components/` (shared React), `app/components/elements/` (design system), `app/form/` (SendouForm), `app/hooks/`, `app/modules/` (in-app libraries such as `i18n`, `search-params`, `persisted-state`, `events`), `app/styles/` (`vars.css`, `utils.css`), `app/utils/` (domain helpers; server-only files are `*.server.ts`). Routes are manual in `app/routes.ts` (not file-based).
- `app/db/`: `sql.ts` creates the Kysely `db` and applies PRAGMAs/custom functions, `node-sqlite-dialect.ts` is the `node:sqlite` Kysely dialect, `tables.ts`/`tables-json.ts` are the schema types, `json-columns.ts` registers JSON columns, `seed/` has the dev seed and factories (`seed/factories`, `seed/core/defineFactory.ts`, `seed/core/faker.ts`), and `reset.ts`/`wipe.ts`/`write-tracker.ts` support tests and setup.
- `app/routines/`: one file per cron job exporting a `Routine` instance (`routine.server.ts`), registered in schedule arrays in `list.server.ts`; `app/entry.server.tsx` schedules them with `node-cron`. To add a routine, create its file (usually with a colocated `.test.ts`) and add it to the right array in `list.server.ts`. Tests must not rely on wall-clock timing; routines with time logic take injectable values/fakes.
- `app/features/api-public/`: public API route modules under `routes/` (flat filenames like `tournament.$id.ts`, `loader`/`action` exports), schemas in `schema.ts`, action response normalization in `api-action-wrapper.server.ts`, and layout middleware in `routes/api.layout.tsx` (`apiCorsMiddleware` + `apiAuthMiddleware` from `api-auth-middleware.server.ts`). Auth uses `Authorization: Bearer <token>`; read-only tokens can only `GET`/`HEAD`, write tokens can mutate; `GET /api/user/:identifier/ids` is public. Tests are colocated as `*.test.ts` and often call the loader/action directly.
- i18n: `react-i18next` with namespaces in `locales/<lang>/*.json` (English is the source; `app/modules/i18n/config.ts` defines languages, namespaces, fallbacks, and always-loaded/game namespaces). `app/modules/i18n/i18n.server.ts` / `i18next.server.ts` are server helpers. Route files declare extra namespaces in `export const handle: SendouRouteHandle = { i18n: ["..."] }`; always-loaded namespaces (`common`, `forms`, `game-misc`, `weapons`, `front`, `friends`) need no declaration. In-game names live in game namespaces and are localized separately.
- Styling: CSS Modules only (`Component.tsx` ↔ `Component.module.css`), CSS custom properties from `app/styles/vars.css` or locally defined; utility classes in `app/styles/utils.css`; CSS nesting with `&`; prefer container queries over media queries; cascade layers are assigned by path in `vite-css-plugins.ts`.

## Commands

- Install and first run: `pnpm install`, then `pnpm run dev`. `pnpm run dev` sets `DB_PATH=db.sqlite3`, runs `pnpm run migrate up`, `pnpm run setup` (seeds if empty, seeds images), `pnpm run i18n:usage`, then `react-router dev --host` on http://localhost:5173. Use `pnpm run dev:fast` to skip migrate/setup/i18n generation, and `pnpm run dev:sandbox` against `db-sandbox.sqlite3`. The admin page (`/admin`) can impersonate the dev admin "Sendou" (id `274`) or regular user "N-ZAP". No `.env` is required for defaults; see `.env.example` and `app/config.ts` / `app/config.server.ts`.
- Build/start: `pnpm run build` runs `i18n:usage` then `react-router build`. `pnpm run start` is intended for the built production server (it runs migrations, vacuums the DB, and serves `build/server/index.js` with `NODE_ENV=production`); its inline `NODE_ENV=production` assignment is POSIX-style, so on Windows run the migrate/vacuum steps separately and set `$env:NODE_ENV = "production"` before invoking `react-router-serve ./build/server/index.js`.
- `pnpm run checks` ([scripts/checks.ts](./scripts/checks.ts)) first runs the steps that write files (biome:fix without the GritQL plugins, translation json format, route typegen), then in parallel: unit tests, typecheck (app and scripts, started already next to the writing steps), knip, the Biome GritQL plugins (only over the files that changed since they last passed, [scripts/check-biome-plugins.ts](./scripts/check-biome-plugins.ts)) and the translation (plural collapse, sync with English, unused keys) and CSS custom property checks. `pnpm run checks:push` runs the slow ones it leaves out, the browser tests and the docs site build (with its internal link check) and type check, and writes no tracked file; `pnpm run checks:all` runs both sets, which is what CI covers. Only a failing check's output is printed — knip means unused exports fail checks, so remove exports nothing imports. It also runs in production mode (`knip --production`, test code left out): an export only tests use is reported too, so delete it if production code doesn't need it, or tag it `@internal` in its JSDoc if it is a helper exported for testing (on a line of its own: `/** @internal */`, or ` * @internal` as the last line of a multi-line block)
- `pnpm run dev:docs` serves the docs site (`docs/site/`, Astro Starlight, live at https://docs.sendou.ink): the MDX docs of `docs/site/src/content/docs/` plus the living docs generated from the core modules, e2e specs and routes; `pnpm run docs:capture` refreshes its route coverage and screenshots from an e2e run, see [living-docs.mdx](./docs/site/src/content/docs/dev/living-docs.mdx)
- `pnpm run typecheck` runs `react-router typegen && tsc --noEmit` (run `pnpm run typecheck:docs` for the docs site after `astro sync --root docs/site`)
- `pnpm run biome:fix` runs Biome code formatter and linter
- `pnpm run test:unit` runs the unit + unit-isolated projects (all `*.test.{ts,tsx}` except browser/heavy/scanner fixture suites); `pnpm run test:browser` runs `*.browser.test.tsx` in real Chromium (headless via `BROWSER_HEADLESS=true`); `pnpm run test:unit:browser` runs both sets; append a file path to any of them to run just that file (e.g. `pnpm run test:unit app/utils/i18n.test.ts`, `pnpm run test:browser app/components/Button.browser.test.tsx`). `test:unit` sets `VITE_SITE_DOMAIN=http://localhost:5173` via `cross-env`, so no manual env is normally needed; Windows-specific prerequisites are below.
- `pnpm run checks` runs the full gate expected before finishing; browser tests and docs build are `checks:push` and run before a push.
- `pnpm run test:heavy` runs what is too slow for `checks` and CI and is only run by hand: the scanner's fixture suite and every `*.heavy.test.ts` file
- `pnpm mutate <source file> [test files...]` is on-demand mutation testing for the pure rule modules (`pnpm mutate --list`): it breaks the source one small step at a time and lists the breakages no unit test notices, see [mutation-testing.mdx](./docs/site/src/content/docs/dev/mutation-testing.mdx). Not part of `checks`
- `pnpm run test:e2e` runs all e2e tests
- `pnpm run test:e2e:flaky-detect` runs all e2e tests and repeats each 10 times
- `pnpm run i18n:sync` syncs translation jsons with English
- `pnpm run dev` starts the dev server (also runs migrations and setup first); `pnpm run seed` rebuilds the dev dataset. The dev admin user ("Sendou") has id 274 (`ADMIN_ID`)
- `pnpm run replay:brackets` ([scripts/replay-brackets.ts](./scripts/replay-brackets.ts)) replays every finalized tournament of `db-sandbox.sqlite3` through the bracket engine and reports where the replay and the stored data disagree, grouped by class with a verdict each (`scripts/replay-brackets/triage.ts`); `--id=<tournament id>` for one tournament, `--sample=<n>`, `--fresh` to start over. The same rebuild is an invariant of the random sequence suite `app/features/tournament-bracket/core/engine/fuzz.test.ts` (`FUZZ_SEEDS=2000` widens it, `FUZZ_SEED=<seed>` replays one)
- `pnpm run backtest:etas` ([scripts/backtest-etas.ts](./scripts/backtest-etas.ts)) replays finalized online tournaments of `db-sandbox.sqlite3` at points in time and prints how far the online ETA simulation's predictions were from the actual match starts, by how far out they were; `--<constant>=a,b` grids an `OnlineConstants` field to tune it
- `pnpm run dev:tools` talks to a running dev server: `scenario <id> [--param=value]` builds a ready state (e.g. a tournament match to play) and prints a link that logs in as its user, `requests` lists recent requests with their SQL queries, `routine`/`switch` control the server, see [dev-tools.md](./docs/dev/dev-tools.md)

## Typescript

- always use named exports
- Remeda is the utility library of choice
- date-fns should be used for date related logic
- do not use `forEach`, prefer `for...of`

## React

- do not use `useMemo`, `useCallback` unless it is to stabilize a `useEffect` dependency array value
- state management is done via plain `useState` and React Context API
- avoid using `useEffect`
- all texts should be provided translations via the react-i18next library's `useTranslation` hook's `t` function
- instead of `&&` operator for conditional rendering, use the ternary operator; enforced by the `no-and-conditional-rendering` Biome plugin
- for localized user-readable time strings use `<LocaleTime />`, `<LocaleTimeRange>` or `useFormatDistanceToNow`. If needed use `useDateTimeFormat` directly. NEVER use e.g. `toLocaleString` directly as it does not include users' language selection.

## Showing a user

- wrap a user in `<UserCard>` (`~/features/user-card/components/UserCard`, its loader spreads `UserCardRepository.findAllByUserIds(Cached)`) when the viewer is sizing them up: people they might play with or against (SendouQ, lobbies, scrims, LFG, match and tournament rosters), people they judge (plus voting/suggestions, seeding) and pages about people (team members, streams, profile). Give its `<Avatar>` the private note `sentiment` so it shows, and `withStatus` for their live status dot only where the existing usages have it
- link straight to the user page (`<UserLink>` or `userPage()`) when the name is a credit (author, organizer, creator, reporter), part of a record (results tables, leaderboards, season history, audit logs), navigation (own account, sidebar, search) or on admin/dev pages
- `withMutualFriends` only where the existing usages have it

## Forms

- forms are built with the `SendouForm` schema-based system: a valibot schema using field builders from `~/form/fields` generates both the UI and server-side validation, see [forms.mdx](./docs/site/src/content/docs/dev/forms.mdx)
- form label/help translations go in `locales/en/forms.json`
- actions are defined with `defineAction` (`~/form/define-action.server`), which parses route params (404 on failure) and the body (`fieldErrors` for SendouForm, error toast otherwise) before the handler runs, see [forms.mdx](./docs/site/src/content/docs/dev/forms.mdx); enforced by the `no-raw-actions` Biome plugin
- fixed-field mutations (an `_action` plus hidden inputs) use `<ActionButton>` which type checks the action and fields against the route's action schema; real multi-input forms instead pass `schema` alongside `_action` to `SubmitButton`; enforced by the `no-raw-action-forms` Biome plugin

## Remix/React Router

- new routes need to be added to `routes.ts`

## Search params

- all URL search param handling goes through `app/modules/search-params/`, see [search-params.mdx](./docs/site/src/content/docs/dev/search-params.mdx) for the conventions
- never use raw `useSearchParams` or `searchParams.get()`; declare params once per feature in a `<feature>-search-params.ts` definition (every param has a default, decode never fails). Enforced by the `no-raw-search-params` Biome plugin
- every definition gets a round-trip test via `assertRoundTrips`

## Web storage

- all `localStorage` / `sessionStorage` access goes through `app/modules/persisted-state/`: declare the value once with `PersistedState.define` (or `defineMap` for a keyed family), typically in a `<feature>-persisted.ts` file, and use `usePersistedState` / `PersistedState.read` / `write`. Enforced by the `no-raw-web-storage` Biome plugin
- every definition gets a round-trip test via `assertRoundTrips` from `persisted-state-test-utils.ts`

## Styling

- use CSS modules
- one file containing React code should have a matching CSS module file e.g. `Component.tsx` should have a file with the same root name i.e. `Component.module.css`
- prefer using [CSS variables](./app/styles/vars.css) for theming
- for any CSS variable used, make sure it is defined either locally or in the `vars.css` file
- for simple styling, prefer [utility classes](./app/styles/utils.css) over creating a new class
- use CSS nesting with the `&` selector to group related selectors (pseudo-classes, pseudo-elements, child selectors, attribute selectors) under their parent instead of repeating the parent selector
- prefer container queries over media queries
- every CSS module is wrapped in a cascade layer by its path (`vite-css-plugins.ts`): `app/components/elements/**` → `elements`, `app/components/*.module.css` → `components`, everything else → `features`. A higher layer always beats a lower one, so a feature can override a shared component's class no matter what order the chunks load in — never reach for `!important` or a specificity hack to win that fight. Two modules in the *same* layer fall back to load order, so a variant of a component's own class (e.g. a divider row of a table) belongs in that component's module, not the caller's.

## SQL / Kysely / migrations / seeding

- database is Sqlite3, driven by Node's built-in `node:sqlite` through a custom Kysely dialect (`app/db/node-sqlite-dialect.ts`); `app/db/sql.ts` creates `db` and sets PRAGMAs/custom functions (`unaccent`, `unicode_lower`); `app/db/tables.ts` contains all tables and columns, `app/db/tables-json.ts` the JSON payload types, and `app/db/json-columns.ts` the columns the dialect parses as JSON (kept in sync by `json-columns.test.ts`).
- database code should only be written in Repository files (`app/features/<feature>/<Name>Repository.server.ts`), see [repositories.mdx](./docs/site/src/content/docs/dev/repositories.mdx) for their conventions
- import `jsonArrayFrom`/`jsonObjectFrom`/`jsonBuildObject` from `~/utils/kysely.server`, never from `kysely/helpers/sqlite` (enforced by the `no-kysely-sqlite-helpers` Biome plugin); JSON columns are registered in `app/db/json-columns.ts`
- migrations are Kysely migrations in `/migrations`, scaffolded with `pnpm run migrate:new "description"` (creates `migrations/<UTC timestamp>-<kebab-description>.ts`) and applied with `pnpm run migrate up`, see [how-to.mdx](./docs/site/src/content/docs/dev/how-to.mdx). Only `up` is supported; no down migrations. Kysely does not wrap SQLite migrations in a transaction, so wrap the body in `db.transaction().execute(async (trx) => { ... })`; new tables need `.modifyEnd(sql\`strict\`)`. `migrations/20260803000000-initial.ts` is the collapsed history and only runs on an empty DB — leave it alone.
- `scripts/migrate.ts` reads `DB_PATH` from the environment or `.env`; on Windows/PowerShell the bare `pnpm run migrate up` has no DB_PATH unless set. Use `$env:DB_PATH = "db.sqlite3"; pnpm run migrate up` for the dev DB, or `pnpm run migrate:sandbox` (sets `DB_PATH=db-sandbox.sqlite3`). `pnpm run dev` already runs migrations with `DB_PATH=db.sqlite3`.
- `/app/db/tables.ts` contains all tables and columns available, see [database-schemas.mdx](./docs/site/src/content/docs/dev/database-schemas.mdx) for how columns should be typed (booleans, timestamps, JSON, enums, SQLite migration quirks). Update `tables.ts` in the same change as a migration.
- if we are working on a branch by default we should add to the migration this branch added instead of creating a brand new one
- seeding: `pnpm run seed` (`cross-env DB_PATH=db.sqlite3 vite-node ./scripts/seed.ts`) rebuilds the dev dataset through `app/db/seed/index.ts` (deletes all rows, runs domain seed modules from `app/db/seed/dev/`). `pnpm run setup` (`DB_PATH=db.sqlite3`) seeds only when the DB has no real users, then seeds images; it runs as part of `pnpm run dev`. Factories live in `app/db/seed/factories` and are built with `defineFactory` (`app/db/seed/core/defineFactory.ts`), faker around `app/db/seed/core/faker.ts`; test setup writes must use factories, never raw writes.
- don't wrap queries in `Promise.all`: `node:sqlite` is synchronous, so they can't run in parallel and it only adds noise; await them one after another (enforced by the `no-promise-all-queries` Biome plugin; the other Kysely rules are listed in [repositories.mdx](./docs/site/src/content/docs/dev/repositories.mdx))
- `db.sqlite3` is the development database (default `DB_PATH`; gitignored)
- `db-test.sqlite3` is the unit test database (blank sans migrations; gitignored and created/migrated automatically by `scripts/ensure-test-db.ts`, which is Vitest's global setup; test workers then load the migrated schema into an in-memory DB). Never edit it by hand.
- `db-sandbox.sqlite3` is a local, disposable copy of production data. Read, write, migrate, run servers against it or delete it freely — it is not connected to production in any way. `pnpm run sandbox:reset` restores it from `db-snapshot.sqlite3`.
- `db-snapshot.sqlite3` is the pristine source `db-sandbox.sqlite3` is reset from, never modify it
- Do not add raw DB writes in tests/dev seed: enforced by the `no-raw-db-writes-in-tests` and `no-raw-db-writes-in-dev-seed` Biome plugins.

## Unit testing / typecheck / browser tests

- library used for unit testing is Vitest; config is split into `vitest.config.ts` projects: `unit` (`vitest.unit.config.ts`, shared module cache `isolate: false`), `unit-isolated` (`vitest.unit-isolated.config.ts`, files detected to use `vi.mock`/`vi.doMock`), `browser` (`vitest.browser.config.ts`), and `heavy` (`vitest.heavy.config.ts`).
- On this Windows machine, always prepend the Node 26 runtime installed by pnpm before running tests/checks:
  ```powershell
  $env:PATH = "$env:LOCALAPPDATA\pnpm\bin;$env:PATH"
  node --version  # v26.15.0
  ```
  The plain `test:unit` script sets `VITE_SITE_DOMAIN=http://localhost:5173`; no `DB_PATH` or other env is needed. The exact working commands are:
  ```powershell
  pnpm run test:unit                                   # unit + unit-isolated, all files
  pnpm run test:unit app/utils/i18n.test.ts            # one file
  pnpm run typecheck                                   # react-router typegen && tsc --noEmit
  pnpm run test:browser                                # real headless Chromium (needs pnpm exec playwright install chromium once)
  pnpm run test:browser app/components/Button.browser.test.tsx
  pnpm run test:unit:browser                           # unit + unit-isolated + browser
  pnpm run test:heavy                                  # slow scanner/heavy tests, by hand only
  ```
- Windows locale caveat: `app/utils/i18n.test.ts` ("defaults to english for unknown language") asserts that an unknown language falls back to English, but `Intl.DisplayNames` falls back to the Windows regional format instead. On a Russian-locale Windows (`ru-RU`) it fails with `expected 'Финляндия' to be 'Finland'`. Run the suite under `en-US` culture for the duration of the command, then restore it:
  ```powershell
  $env:PATH = "$env:LOCALAPPDATA\pnpm\bin;$env:PATH"
  $culture = (Get-Culture).Name
  try {
    Set-Culture -CultureInfo en-US
    pnpm run test:unit
  } finally {
    Set-Culture -CultureInfo $culture
  }
  ```
  `Set-Culture` updates the current user's regional format for new processes; the `finally` block restores the original culture. `LANG`/`LC_ALL` do not affect ICU default locale on Windows.
- Known pre-existing full-suite flakes on this Windows baseline: a full `test:unit` run can fail `app/features/scanner-ingest/core/ReplayCodes.test.ts` (shared `process.env.TZ` contamination from `vods-utils.test.ts` setting `Pacific/Kiritimati`) and occasionally times out `app/features/feed/core/FeedItems.server.test.ts`; both files pass when run alone. Re-run the individual file to confirm before treating it as a regression.
- `pnpm run typecheck` uses `react-router typegen` first; run `pnpm run typecheck:docs` only when working on the docs site.
- Browser tests are `*.browser.test.tsx` run by `@vitest/browser-playwright` in Chromium; install Chromium once with `pnpm exec playwright install chromium`. `pnpm run test:browser:ui` runs browser tests in watch mode (headful unless `BROWSER_HEADLESS=true`).
- Vitest browser mode can be used to write tests for components
- name a test after the behaviour it establishes, with no `"should "` prefix (`test("returns null for an unknown id")`)
- `describe` takes the bare function name, except for files consumed through a `* as Module` import, where it takes `Module.fn` — the way callers write it
- when a test is `input -> expected output` with no setup, make it a `test.each` table rather than a run of near-identical `test` blocks; give every row a short label (`$why`, `%s`) so a failure names the case
- test and dev-seed setup writes go through factories, never raw repository/db calls (enforced by the `no-raw-db-writes-in-tests` and `no-raw-db-writes-in-dev-seed` Biome plugins). Factories are setup only: the operation under test is called through its repository directly, never through a factory
- users come from `UserFactory.pool()` declared at module scope and filled in `beforeEach` — never a module-level `let` reassigned per test. Where positions carry meaning, name them with accessors next to the pool (`const actorId = () => users.id(1)`)
- a test file that needs seconds of real computation is named `*.heavy.test.ts`, which moves it from the unit project to `pnpm run test:heavy`
- fixture builders shared by more than one test file live in a `tests/` folder of the feature they belong to (`app/features/<feature>/**/tests/fixtures.ts`); don't copy a builder into a second file

## i18n

- by default everything should be translated via i18next
- some a11y labels or text that should not normally be encountered by user (example given, error message by server) can be english
- before adding a new translation, check that one doesn't already exist you can reuse (particularly in the common.json)
- add only English translation, other languages fall back to English until translated (never add empty strings); run `pnpm run i18n:sync` after removing or renaming keys
- when using namespace e.g. `const { t } = useTranslation(["settings"]);` it needs to be defined in the `handle` for that route e.g. `export const handle: SendouRouteHandle = { i18n: ["settings"], ... }`. Certain namespaces are always included and you don't have to worry about those: "common", "forms", "game-misc", "weapons", "front", "friends"
- if changing translation key names make sure to port over any already translated values for non-english languages if the english language is unchanged

## Changelog

- every user facing change needs a changelog entry, added in the same commit as the change itself. One file per change, a commit can add several. Purely internal work (refactors, dependency bumps, dev tooling, tests) gets none
- entries live at `changelog/YYYY-MM-DD-<slug>.md` and are never deleted, they are the update history
- frontmatter is `type` (`feature` or `bug`) and optionally `navItem`, which picks the icon(s) shown next to the entry: one of `NAV_ICONS` (`app/utils/urls.ts`), or a list of them (`navItem: [calendar, scrims]`) when the change spans several pages. Omitted = the sendou.ink logo. Pick the icon of the page or feature the change is about (`medal` for tournaments, `t` for teams, `u` for user pages). A change to a page with no icon of its own is filed under the closest existing one
- the body is either short (a one line headline) or long (headline followed by a markdown bullet list, for a big feature release)
- write them for users and not developers: what changed for them, not how it was implemented
- don't start the headline with the feature's name (`Map planner: …`): the `navItem` icon already says where the change is

```md
---
navItem: plans
type: feature
---
Map planner improvements

- Plans are saved and restored when you come back to the page
- Undo & redo are back, now in the toolbar
```

- on update day these become the image posted on social media, see [how-to.mdx](./docs/site/src/content/docs/dev/how-to.mdx)

## Scanner feature (app/features/scanner)

- computer-vision match-event detection; full docs in `docs/site/src/content/feature-readmes/scanner.mdx` — read it before touching detector/recognition code
- images are plain typed arrays (`core/image.ts`, no OpenCV): image operations reproduce OpenCV's 8-bit output bit for bit, so fixtures and thresholds stay valid — a new one gets a case pinned to OpenCV's output in `tests/image-kernel-cases.ts`
- fixture workflow: every live misread becomes a fixture under `app/features/scanner/tests/fixtures/`; ground-truth labels are hand-corrected by the maintainer and definitive over any matcher output
- test with `pnpm test:heavy`; accuracy report with `pnpm scanner:report`; atlas regen commands and the assets-repo/CDN flow are in the README
- events, snap tables, and fixtures speak sendou ids (`ModeShort`/`StageId`/weapon ids/`Ability`) — never reintroduce English game-name literals outside the generated localized snap tables
