import type { TierName } from "~/features/mmr/mmr-constants";
import type { TournamentTierNumber } from "~/features/tournament/core/tiering";
import type { WeaponMetaFormat } from "../weapon-meta-types";

/**
 * Maps tournament tiers and team sizes into the weapon meta's skill buckets and formats.
 * Tournament tiers X..C fold into the SendouQ tier names; 1v1 has no supported format.
 */

const TOURNAMENT_TIER_TO_SKILL_BUCKET: Record<TournamentTierNumber, TierName> =
	{
		1: "LEVIATHAN",
		2: "DIAMOND",
		3: "PLATINUM",
		4: "GOLD",
		5: "GOLD",
		6: "SILVER",
		7: "BRONZE",
		8: "IRON",
		9: "IRON",
	};

/** Skill bucket of a tournament tier number, `null` when the tournament is untiered. */
export function tournamentTierToSkillBucket(
	tier: TournamentTierNumber | null,
): TierName | null {
	if (tier === null) return null;

	return TOURNAMENT_TIER_TO_SKILL_BUCKET[tier];
}

/** Format of a team size, `null` for unsupported sizes such as 1v1. */
export function formatFromTeamSize(
	size: number | null | undefined,
): WeaponMetaFormat | null {
	if (size === undefined || size === null || size === 4) return "4v4";
	if (size === 3) return "3v3";
	if (size === 2) return "2v2";

	return null;
}
