import { describe, expect, test } from "vitest";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import * as ProfileMetaMatch from "./ProfileMetaMatch";

const metaRow = (weaponId: MainWeaponId, pickRate: number, winRate = 0.5) => ({
	weaponId,
	pickRate,
	winRate,
});

describe("ProfileMetaMatch.computeProfileMetaMatch", () => {
	test("only top meta weapon gives 100", () => {
		const result = ProfileMetaMatch.computeProfileMetaMatch({
			playerWeapons: [{ weaponSplId: 40, count: 10 }],
			metaRows: [metaRow(40, 0.3), metaRow(41, 0.1)],
		});

		expect(result?.percentage).toBe(100);
		expect(result?.weapons).toEqual([
			{ weaponId: 40, usageShare: 1, pickRate: 0.3, winRate: 0.5 },
		]);
	});

	test("only weapons absent from the meta gives 0", () => {
		const result = ProfileMetaMatch.computeProfileMetaMatch({
			playerWeapons: [{ weaponSplId: 200, count: 6 }],
			metaRows: [metaRow(40, 0.3)],
		});

		expect(result?.percentage).toBe(0);
		expect(result?.weapons).toEqual([
			{ weaponId: 200, usageShare: 1, pickRate: 0, winRate: 0 },
		]);
	});

	test("weights weapon relevance by usage share and rounds", () => {
		const result = ProfileMetaMatch.computeProfileMetaMatch({
			playerWeapons: [
				{ weaponSplId: 40, count: 75 },
				{ weaponSplId: 41, count: 25 },
			],
			metaRows: [metaRow(40, 0.4, 0.55), metaRow(41, 0.2, 0.45)],
		});

		expect(result?.percentage).toBe(88);
		expect(result?.weapons).toEqual([
			{ weaponId: 40, usageShare: 0.75, pickRate: 0.4, winRate: 0.55 },
			{ weaponId: 41, usageShare: 0.25, pickRate: 0.2, winRate: 0.45 },
		]);
	});

	test("folds alt skins into the canonical weapon", () => {
		const result = ProfileMetaMatch.computeProfileMetaMatch({
			playerWeapons: [
				{ weaponSplId: 45, count: 5 },
				{ weaponSplId: 40, count: 5 },
			],
			metaRows: [metaRow(40, 0.3)],
		});

		expect(result?.percentage).toBe(100);
		expect(result?.weapons).toEqual([
			{ weaponId: 40, usageShare: 1, pickRate: 0.3, winRate: 0.5 },
		]);
	});

	test.each<{
		why: string;
		playerWeapons: Array<{ weaponSplId: MainWeaponId; count: number }>;
		metaRows: Array<{
			weaponId: MainWeaponId;
			pickRate: number;
			winRate: number;
		}>;
	}>([
		{
			why: "no player weapons",
			playerWeapons: [],
			metaRows: [metaRow(40, 0.3)],
		},
		{
			why: "no meta rows",
			playerWeapons: [{ weaponSplId: 40, count: 3 }],
			metaRows: [],
		},
		{
			why: "no positive counts",
			playerWeapons: [{ weaponSplId: 40, count: 0 }],
			metaRows: [metaRow(40, 0.3)],
		},
	])("returns null for $why", ({ playerWeapons, metaRows }) => {
		expect(
			ProfileMetaMatch.computeProfileMetaMatch({ playerWeapons, metaRows }),
		).toBeNull();
	});
});
