import type { TierName } from "~/features/mmr/mmr-constants";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { canonicalWeaponSplId } from "~/modules/in-game-lists/weapon-ids";
import { MIN_SAMPLE_SIZE } from "../weapon-meta-constants";
import type {
	SendouQSourceRow,
	TierDistribution,
	TournamentSourceRow,
	WeaponMetaFormat,
	WeaponMetaMode,
	WeaponMetaSkill,
	WeaponMetaSnapshotRow,
	WeaponMetaTimeframe,
} from "../weapon-meta-types";
import {
	formatFromTeamSize,
	tournamentTierToSkillBucket,
} from "./SkillBuckets";

/**
 * Pure weapon meta formulas and snapshot merging: pick rate, win rate, normalized tournament
 * placement, sample threshold, tier distribution and folding grouped SendouQ/tournament source
 * rows into the canonical weapon rows a snapshot stores.
 */

/**
 * Share of all picks in a slice the weapon took, 0 for an empty slice.
 * @internal
 */
export function pickRate(picks: number, totalPicks: number): number {
	if (totalPicks <= 0) return 0;

	return picks / totalPicks;
}

/**
 * Share of the weapon's counted maps its reporting players won, 0 when it has no picks.
 * @internal
 */
export function winRate(wins: number, picks: number): number {
	if (picks <= 0) return 0;

	return wins / picks;
}

/**
 * Normalized tournament placement (placement / participants), `null` when unknown.
 * @internal
 */
export function normalizePlacement(
	placement: number | null,
	participantCount: number | null,
): number | null {
	if (
		placement === null ||
		participantCount === null ||
		participantCount <= 0
	) {
		return null;
	}

	return placement / participantCount;
}

/** Mean of the known normalized placements, `null` when none are known. @internal */
export function averagePlacement(
	normalizedPlacements: Array<number | null>,
): number | null {
	const known = normalizedPlacements.filter(
		(placement): placement is number => placement !== null,
	);
	if (known.length === 0) return null;

	return known.reduce((sum, placement) => sum + placement, 0) / known.length;
}

/** Whether a slice's sample is too small to be ranked. */
export function isBelowThreshold(sampleSize: number): boolean {
	return sampleSize < MIN_SAMPLE_SIZE;
}

/** Merges grouped source rows into canonical snapshot rows with rates and tier distributions. */
export function buildSnapshotRows({
	timeframe,
	sendouq,
	tournaments,
	buildCounts,
}: {
	timeframe: WeaponMetaTimeframe;
	sendouq: readonly SendouQSourceRow[];
	tournaments: readonly TournamentSourceRow[];
	buildCounts: ReadonlyMap<MainWeaponId, number>;
}): WeaponMetaSnapshotRow[] {
	const slices = new Map<string, SliceAccumulator>();

	for (const row of sendouq) {
		addPick(slices, {
			weaponId: canonicalWeaponSplId(row.weaponSplId),
			mode: row.mode,
			format: "4v4",
			mappedTier: row.tierName,
			picks: row.picks,
			wins: row.wins,
			placementSum: 0,
			placementCount: 0,
		});
	}

	for (const row of tournaments) {
		const format = formatFromTeamSize(row.teamSize);
		if (!format) continue;

		addPick(slices, {
			weaponId: canonicalWeaponSplId(row.weaponSplId),
			mode: row.mode,
			format,
			mappedTier: tournamentTierToSkillBucket(row.tier),
			picks: row.picks,
			wins: row.wins,
			placementSum: row.placementSum,
			placementCount: row.placementCount,
		});
	}

	const totalPicks = new Map<string, number>();
	for (const slice of slices.values()) {
		const key = sliceGroupKey(slice);
		totalPicks.set(key, (totalPicks.get(key) ?? 0) + slice.picks);
	}

	const rows: WeaponMetaSnapshotRow[] = [];
	for (const slice of slices.values()) {
		if (slice.picks <= 0) continue;

		rows.push({
			weaponId: slice.weaponId,
			mode: slice.mode,
			timeframe,
			format: slice.format,
			skill: slice.skill,
			pickRate: pickRate(
				slice.picks,
				totalPicks.get(sliceGroupKey(slice)) ?? 0,
			),
			winRate: winRate(slice.wins, slice.picks),
			averagePlacement:
				slice.placementCount > 0
					? slice.placementSum / slice.placementCount
					: null,
			sampleSize: slice.picks,
			tierDistribution: { ...slice.tierDistribution },
			buildCount: buildCounts.get(slice.weaponId) ?? 0,
		});
	}

	return rows.sort(
		(a, b) =>
			a.weaponId - b.weaponId ||
			a.mode.localeCompare(b.mode) ||
			a.format.localeCompare(b.format) ||
			a.skill.localeCompare(b.skill),
	);
}

interface SliceAccumulator {
	weaponId: MainWeaponId;
	mode: WeaponMetaMode;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
	picks: number;
	wins: number;
	placementSum: number;
	placementCount: number;
	tierDistribution: TierDistribution;
}

function addPick(
	slices: Map<string, SliceAccumulator>,
	{
		weaponId,
		mode,
		format,
		mappedTier,
		picks,
		wins,
		placementSum,
		placementCount,
	}: {
		weaponId: MainWeaponId;
		mode: SendouQSourceRow["mode"];
		format: WeaponMetaFormat;
		mappedTier: TierName | null;
		picks: number;
		wins: number;
		placementSum: number;
		placementCount: number;
	},
) {
	if (picks <= 0) return;

	for (const targetMode of [mode, "ALL"] as const) {
		const targetSkills: WeaponMetaSkill[] = ["ALL"];
		if (mappedTier) targetSkills.push(mappedTier);

		for (const targetSkill of targetSkills) {
			const key = `${weaponId}|${targetMode}|${format}|${targetSkill}`;
			let slice = slices.get(key);
			if (!slice) {
				slice = {
					weaponId,
					mode: targetMode,
					format,
					skill: targetSkill,
					picks: 0,
					wins: 0,
					placementSum: 0,
					placementCount: 0,
					tierDistribution: {},
				};
				slices.set(key, slice);
			}

			slice.picks += picks;
			slice.wins += wins;
			slice.placementSum += placementSum;
			slice.placementCount += placementCount;
			if (mappedTier) {
				slice.tierDistribution[mappedTier] =
					(slice.tierDistribution[mappedTier] ?? 0) + picks;
			}
		}
	}
}

function sliceGroupKey(slice: {
	mode: WeaponMetaMode;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
}) {
	return `${slice.mode}|${slice.format}|${slice.skill}`;
}
