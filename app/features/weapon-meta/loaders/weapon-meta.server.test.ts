import { describe, expect, test } from "vitest";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { wrappedLoader } from "~/utils/Test";
import { weaponMetaSearchParams } from "../weapon-meta-search-params";
import { loader } from "./weapon-meta.server";

const SNAPSHOT_AT = 1_700_086_400;

const weaponMetaLoader = wrappedLoader<Awaited<ReturnType<typeof loader>>>({
	loader,
});

async function seedStat({
	weaponId = 40,
	pickRate = 0.25,
	winRate = 0.5,
	mode = "SZ" as const,
	timeframe = "season" as const,
	format = "4v4" as const,
	skill = "ALL" as const,
	sampleSize = 40,
}: {
	weaponId?: MainWeaponId;
	pickRate?: number;
	winRate?: number;
	mode?: "SZ" | "TC" | "RM" | "CB";
	timeframe?: "week" | "month" | "season";
	format?: "4v4" | "3v3" | "2v2";
	skill?: "ALL" | "GOLD";
	sampleSize?: number;
} = {}) {
	await WeaponMetaStatsFactory.create({
		snapshotAt: SNAPSHOT_AT,
		weaponId,
		pickRate,
		winRate,
		mode,
		timeframe,
		format,
		skill,
		sampleSize,
	});
}

describe("weapon meta overview loader", () => {
	test("uses the default slice and adds trends for the top weapons by pick rate", async () => {
		await seedStat({ weaponId: 40, pickRate: 0.3, winRate: 0.55 });
		await seedStat({ weaponId: 41, pickRate: 0.1, winRate: 0.45 });

		const data = await weaponMetaLoader({ url: "/weapon-meta" });

		expect(data.snapshotAt).toBe(SNAPSHOT_AT);
		expect(data.weapons.map((weapon) => weapon.weaponId)).toEqual([40, 41]);
		expect(data.trends).toEqual([
			{
				weaponId: 40,
				points: [
					expect.objectContaining({
						snapshotAt: SNAPSHOT_AT,
						pickRate: 0.3,
						winRate: 0.55,
					}),
				],
			},
			{
				weaponId: 41,
				points: [
					expect.objectContaining({
						snapshotAt: SNAPSHOT_AT,
						pickRate: 0.1,
						winRate: 0.45,
					}),
				],
			},
		]);
	});

	test("filters by the slice params in the URL", async () => {
		await seedStat({ weaponId: 40, pickRate: 0.4 });
		await seedStat({
			weaponId: 41,
			pickRate: 0.2,
			mode: "TC",
			timeframe: "week",
			format: "3v3",
			skill: "GOLD",
		});

		const url = weaponMetaSearchParams.href("/weapon-meta", {
			mode: "TC",
			timeframe: "week",
			format: "3v3",
			skill: "GOLD",
		});
		const data = await weaponMetaLoader({ url });

		expect(data.weapons.map((weapon) => weapon.weaponId)).toEqual([41]);
		expect(data.trends.map((trend) => trend.weaponId)).toEqual([41]);
	});

	test("returns empty data without snapshots", async () => {
		const data = await weaponMetaLoader({ url: "/weapon-meta" });

		expect(data).toEqual({ snapshotAt: null, weapons: [], trends: [] });
	});

	test("caps the trend series at three weapons", async () => {
		for (const [weaponId, pickRate] of [
			[1000, 0.1],
			[40, 0.4],
			[200, 0.3],
			[41, 0.2],
		] as const) {
			await seedStat({ weaponId, pickRate });
		}

		const data = await weaponMetaLoader({ url: "/weapon-meta" });

		expect(data.weapons).toHaveLength(4);
		expect(data.trends.map((trend) => trend.weaponId)).toEqual([40, 200, 41]);
	});
});
