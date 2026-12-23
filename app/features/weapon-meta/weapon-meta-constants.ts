import { TIERS } from "~/features/mmr/mmr-constants";
import { rankedModesShort } from "~/modules/in-game-lists/modes";
import type {
	WeaponMetaFormat,
	WeaponMetaMode,
	WeaponMetaOverviewSort,
	WeaponMetaSkill,
	WeaponMetaTimeframe,
} from "./weapon-meta-types";

/** Below this sample size a slice's stats are not reliable enough to rank. */
export const MIN_SAMPLE_SIZE = 30;

/** How many days of daily snapshots are kept for trends. */
export const SNAPSHOT_RETENTION_DAYS = 180;

export const WEAPON_META_TIMEFRAMES: readonly WeaponMetaTimeframe[] = [
	"week",
	"month",
	"season",
];

export const WEAPON_META_FORMATS: readonly WeaponMetaFormat[] = [
	"4v4",
	"3v3",
	"2v2",
];

/** All modes a snapshot row can have: the ranked modes plus the `ALL` aggregate. */
export const WEAPON_META_MODES: readonly WeaponMetaMode[] = [
	...rankedModesShort,
	"ALL",
];

export const WEAPON_META_SKILLS: readonly WeaponMetaSkill[] = [
	"ALL",
	...TIERS.map((tier) => tier.name),
];

export const WEAPON_META_OVERVIEW_SORTS: readonly WeaponMetaOverviewSort[] = [
	"pickRate",
	"winRate",
	"name",
];

export const MAX_TREND_SERIES = 3;
export const UPCOMING_META_HORIZON_DAYS = 30;
export const UPCOMING_META_MAX_TOURNAMENTS = 5;
export const UPCOMING_META_TOP_WEAPONS = 3;
export const TOURNAMENT_CARD_TOP_WEAPONS = 5;
