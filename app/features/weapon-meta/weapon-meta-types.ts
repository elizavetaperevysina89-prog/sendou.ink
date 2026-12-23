import type { TierName } from "~/features/mmr/mmr-constants";
import type { TournamentTierNumber } from "~/features/tournament/core/tiering";
import type {
	MainWeaponId,
	RankedModeShort,
} from "~/modules/in-game-lists/types";

/** Mode a weapon meta snapshot row is aggregated for; `ALL` pools the ranked modes. */
export type WeaponMetaMode = RankedModeShort | "ALL";

/** Window the stats were aggregated over. */
export type WeaponMetaTimeframe = "week" | "month" | "season";

/** Team format the stats were aggregated for. */
export type WeaponMetaFormat = "4v4" | "3v3" | "2v2";

/** Skill bucket of a snapshot row: SendouQ tier name or `ALL`. */
export type WeaponMetaSkill = "ALL" | TierName;

/** Counts of picks per SendouQ tier name. */
export type TierDistribution = Partial<Record<TierName, number>>;

/** Sort orders supported by the overview. */
export type WeaponMetaOverviewSort = "pickRate" | "winRate" | "name";

/** One persisted slice row, without the snapshot day it was computed for. */
export interface WeaponMetaSnapshotRow {
	weaponId: MainWeaponId;
	mode: WeaponMetaMode;
	timeframe: WeaponMetaTimeframe;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
	pickRate: number;
	winRate: number;
	averagePlacement: number | null;
	sampleSize: number;
	tierDistribution: TierDistribution;
	buildCount: number;
}

/** A stats row without its slice dimensions, as published by the API. */
export type WeaponMetaStat = Omit<
	WeaponMetaSnapshotRow,
	"mode" | "timeframe" | "format" | "skill"
>;

/** One snapshot day of a weapon's trend. */
export interface WeaponMetaTrendPoint {
	snapshotAt: number;
	pickRate: number;
	winRate: number;
	averagePlacement: number | null;
	sampleSize: number;
}

/** SendouQ picks aggregated by weapon, mode and group tier. */
export interface SendouQSourceRow {
	weaponSplId: MainWeaponId;
	mode: RankedModeShort;
	tierName: TierName | null;
	picks: number;
	wins: number;
}

/** Tournament picks aggregated by weapon, mode, tier and team size. */
export interface TournamentSourceRow {
	weaponSplId: MainWeaponId;
	mode: RankedModeShort;
	tier: TournamentTierNumber | null;
	teamSize: number;
	picks: number;
	wins: number;
	placementSum: number;
	placementCount: number;
}
