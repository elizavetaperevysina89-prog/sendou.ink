import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { canonicalWeaponSplId } from "~/modules/in-game-lists/weapon-ids";

/**
 * Compares a player's reported weapons against a reliable meta slice: the percentage is the
 * usage-share-weighted average of each weapon's pick rate relative to the meta's highest.
 */

/** One of the player's weapons in the season preferences comparison. */
export interface ProfileMetaMatchWeapon {
	weaponId: MainWeaponId;
	usageShare: number;
	pickRate: number;
	winRate: number;
}

/** Result of comparing a player's weapons with the meta, `null` when either side is empty. */
export interface ProfileMetaMatch {
	percentage: number;
	weapons: ProfileMetaMatchWeapon[];
}

/** Computes the weighted match percentage and per-weapon breakdown, or `null` without input. */
export function computeProfileMetaMatch({
	playerWeapons,
	metaRows,
}: {
	playerWeapons: ReadonlyArray<{
		weaponSplId: MainWeaponId;
		count: number;
	}>;
	metaRows: ReadonlyArray<{
		weaponId: MainWeaponId;
		pickRate: number;
		winRate: number;
	}>;
}): ProfileMetaMatch | null {
	if (playerWeapons.length === 0 || metaRows.length === 0) return null;

	const metaByWeapon = new Map<
		MainWeaponId,
		{ pickRate: number; winRate: number }
	>();
	for (const row of metaRows) {
		metaByWeapon.set(canonicalWeaponSplId(row.weaponId), {
			pickRate: row.pickRate,
			winRate: row.winRate,
		});
	}

	const counts = new Map<MainWeaponId, number>();
	for (const entry of playerWeapons) {
		if (entry.count <= 0) continue;
		const weaponId = canonicalWeaponSplId(entry.weaponSplId);
		counts.set(weaponId, (counts.get(weaponId) ?? 0) + entry.count);
	}
	const totalCount = [...counts.values()].reduce(
		(sum, count) => sum + count,
		0,
	);
	if (totalCount <= 0) return null;

	const maxPickRate = Math.max(...metaRows.map((row) => row.pickRate));
	const weapons = [...counts.entries()].map(([weaponId, count]) => {
		const meta = metaByWeapon.get(weaponId);
		const pickRate = meta?.pickRate ?? 0;
		const winRate = meta?.winRate ?? 0;
		const usageShare = count / totalCount;

		return {
			weaponId,
			usageShare,
			pickRate,
			winRate,
			relevance:
				meta && maxPickRate > 0 ? Math.max(0, meta.pickRate) / maxPickRate : 0,
		};
	});

	const weighted = weapons.reduce(
		(sum, weapon) => sum + weapon.usageShare * weapon.relevance,
		0,
	);
	const percentage = Math.min(100, Math.max(0, Math.round(weighted * 100)));

	return {
		percentage,
		weapons: weapons
			.sort((a, b) => b.usageShare - a.usageShare)
			.map(({ weaponId, usageShare, pickRate, winRate }) => ({
				weaponId,
				usageShare,
				pickRate,
				winRate,
			})),
	};
}
