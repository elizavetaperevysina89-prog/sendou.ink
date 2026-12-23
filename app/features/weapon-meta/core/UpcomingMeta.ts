import type { TournamentTierNumber } from "~/features/tournament/core/tiering";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import {
	UPCOMING_META_HORIZON_DAYS,
	UPCOMING_META_MAX_TOURNAMENTS,
	UPCOMING_META_TOP_WEAPONS,
} from "../weapon-meta-constants";
import type {
	WeaponMetaFormat,
	WeaponMetaSkill,
	WeaponMetaSnapshotRow,
} from "../weapon-meta-types";
import {
	formatFromTeamSize,
	tournamentTierToSkillBucket,
} from "./SkillBuckets";
import { isBelowThreshold } from "./WeaponMeta";

/**
 * Forecasts the top weapons of upcoming tournaments within the horizon from the latest season's
 * ALL-mode reliable slices, resolving each tournament's skill bucket with an ALL fallback.
 */

const SECONDS_PER_DAY = 86_400;

/** An upcoming tournament the forecast can be built for. */
export interface UpcomingMetaTournament {
	tournamentId: number;
	name: string;
	/** Database timestamp (unix seconds) of the event. */
	startsAt: number;
	/** Confirmed tier, `null` when not decided yet. */
	tier: TournamentTierNumber | null;
	/** Tentative tier from the organization's history, `null` when none. */
	tentativeTier: TournamentTierNumber | null;
	/** `Tournament.settings.minMembersPerTeam` */
	teamSize: number | null | undefined;
}

/** One weapon's predicted stats for an upcoming tournament. */
export interface UpcomingMetaWeapon {
	weaponId: MainWeaponId;
	pickRate: number;
	winRate: number;
}

/** Forecast for one upcoming tournament. */
export interface UpcomingMetaResult {
	tournamentId: number;
	name: string;
	startsAt: number;
	bucket: WeaponMetaSkill;
	weapons: UpcomingMetaWeapon[];
}

/** Nearest upcoming tournaments with a forecast, omitting those without reliable data. */
export function buildUpcomingMeta({
	now,
	tournaments,
	metaSlices,
}: {
	now: number;
	tournaments: readonly UpcomingMetaTournament[];
	metaSlices: readonly WeaponMetaSnapshotRow[];
}): UpcomingMetaResult[] {
	const horizonEnd = now + UPCOMING_META_HORIZON_DAYS * SECONDS_PER_DAY;
	const upcoming = tournaments
		.filter(
			(tournament) =>
				tournament.startsAt > now && tournament.startsAt <= horizonEnd,
		)
		.sort((a, b) => a.startsAt - b.startsAt);

	const results: UpcomingMetaResult[] = [];
	for (const tournament of upcoming) {
		if (results.length >= UPCOMING_META_MAX_TOURNAMENTS) break;

		const format = formatFromTeamSize(tournament.teamSize);
		if (!format) continue;

		const resolvedBucket = resolveSkillBucket(tournament, now);
		const bucketRows = reliableRows(metaSlices, format, resolvedBucket);
		const fallbackRows =
			bucketRows.length === 0 && resolvedBucket !== "ALL"
				? reliableRows(metaSlices, format, "ALL")
				: [];
		const rows = bucketRows.length > 0 ? bucketRows : fallbackRows;
		if (rows.length === 0) continue;

		const weapons = [...rows]
			.sort((a, b) => b.pickRate - a.pickRate)
			.slice(0, UPCOMING_META_TOP_WEAPONS)
			.map((row) => ({
				weaponId: row.weaponId,
				pickRate: row.pickRate,
				winRate: row.winRate,
			}));
		if (weapons.length === 0) continue;

		results.push({
			tournamentId: tournament.tournamentId,
			name: tournament.name,
			startsAt: tournament.startsAt,
			bucket: bucketRows.length > 0 ? resolvedBucket : "ALL",
			weapons,
		});
	}

	return results;
}

function resolveSkillBucket(
	tournament: UpcomingMetaTournament,
	now: number,
): WeaponMetaSkill {
	const confirmed = tournamentTierToSkillBucket(tournament.tier);
	if (confirmed) return confirmed;

	if (tournament.startsAt > now) {
		const tentative = tournamentTierToSkillBucket(tournament.tentativeTier);
		if (tentative) return tentative;
	}

	return "ALL";
}

function reliableRows(
	metaSlices: readonly WeaponMetaSnapshotRow[],
	format: WeaponMetaFormat,
	skill: WeaponMetaSkill,
) {
	return metaSlices.filter(
		(row) =>
			row.mode === "ALL" &&
			row.format === format &&
			row.skill === skill &&
			!isBelowThreshold(row.sampleSize),
	);
}
