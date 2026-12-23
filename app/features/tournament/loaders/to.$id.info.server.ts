import type { LoaderFunctionArgs } from "react-router";
import * as TournamentDuration from "~/features/availability/core/TournamentDuration.server";
import * as TrophyMacro from "~/features/tournament/core/TrophyMacro";
import type { TournamentTierNumber } from "~/features/tournament/core/tiering";
import * as SavedCalendarEventRepository from "~/features/tournament/SavedCalendarEventRepository.server";
import * as TournamentRepository from "~/features/tournament/TournamentRepository.server";
import type { Tournament } from "~/features/tournament-bracket/core/Tournament";
import { tournamentFromParams } from "~/features/tournament-bracket/core/Tournament.server";
import * as TrophyRepository from "~/features/trophies/TrophyRepository.server";
import {
	formatFromTeamSize,
	tournamentTierToSkillBucket,
} from "~/features/weapon-meta/core/SkillBuckets";
import { findFormatMetaSlices } from "~/features/weapon-meta/core/WeaponMetaCache.server";
import { TOURNAMENT_CARD_TOP_WEAPONS } from "~/features/weapon-meta/weapon-meta-constants";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import { logger } from "~/utils/logger";

export const loader = async ({ params }: LoaderFunctionArgs) => {
	const { tournament, tournamentId, user } = await tournamentFromParams(
		params,
		{
			for: "view",
		},
	);

	const { description, trophyId } =
		await TournamentRepository.findDescriptionById(tournamentId);
	const trophyModel =
		trophyId !== null && description && TrophyMacro.isUsedIn(description)
			? await TrophyRepository.findModelById(trophyId)
			: null;
	const endsAt =
		(await estimatedEnd(tournament)?.catch((error) => {
			logger.error("Failed to estimate the tournament's end", error);
			return null;
		})) ?? null;
	const weaponMeta = await tournamentWeaponMeta(tournament);

	if (!user) {
		return { isSaved: false, description, trophyModel, endsAt, weaponMeta };
	}

	return {
		isSaved: await SavedCalendarEventRepository.isSaved({
			userId: user.id,
			tournamentId,
		}),
		description,
		trophyModel,
		endsAt,
		weaponMeta,
	};
};

async function tournamentWeaponMeta(tournament: Tournament) {
	const format = formatFromTeamSize(tournament.minMembersPerTeam);
	if (!format) return [];

	const skill =
		tournamentTierToSkillBucket(tournament.ctx.tier) ??
		(!tournament.hasStarted
			? tournamentTierToSkillBucket(
					tournament.ctx.tentativeTier as TournamentTierNumber | null,
				)
			: null) ??
		"ALL";
	const slices = await findFormatMetaSlices();

	return slices
		.filter(
			(row) =>
				row.mode === "ALL" && row.format === format && row.skill === skill,
		)
		.toSorted((a, b) => b.pickRate - a.pickRate || a.weaponId - b.weaponId)
		.slice(0, TOURNAMENT_CARD_TOP_WEAPONS)
		.map((row) => ({
			weaponId: row.weaponId,
			pickRate: row.pickRate,
			winRate: row.winRate,
		}));
}

function estimatedEnd(tournament: Tournament) {
	if (tournament.isLeague) return null;
	if (tournament.ctx.startsAt <= new Date()) return null;
	const isMultiSession = tournament.ctx.settings.bracketProgression.some(
		(bracket) => bracket.startTime,
	);
	if (isMultiSession) return null;

	return TournamentDuration.estimatedEndsAt({
		name: tournament.ctx.name,
		organizationId: tournament.ctx.organization?.id ?? null,
		startsAt: dateToDatabaseTimestamp(tournament.ctx.startsAt),
		minMembersPerTeam: tournament.minMembersPerTeam,
		bracketTypes: tournament.ctx.settings.bracketProgression.map(
			(bracket) => bracket.type,
		),
		teamCount: tournament.ctx.teams.length,
	});
}
