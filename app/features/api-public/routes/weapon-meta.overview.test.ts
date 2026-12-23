import { describe, expect, test } from "vitest";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import { wrappedLoader } from "~/utils/Test";
import type { GetWeaponMetaOverviewResponse } from "../schema";
import { loader } from "./weapon-meta.overview";

const overviewLoader = wrappedLoader<Response>({ loader });

const SNAPSHOT_AT = 1_700_086_400;

async function fetchOverview(query = "") {
	const response = await overviewLoader({
		url: `/api/weapon-meta/overview${query}`,
	});

	return {
		status: response.status,
		body: (await response.json()) as GetWeaponMetaOverviewResponse,
	};
}

describe("GET /api/weapon-meta/overview", () => {
	test("returns the latest snapshot's reliable weapons sorted by pick rate", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.25,
			winRate: 0.5,
			averagePlacement: 0.2,
			sampleSize: 40,
			tierDistribution: { GOLD: 40 },
			buildCount: 2,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 41,
			pickRate: 0.5,
			winRate: 0.45,
			sampleSize: 40,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 200,
			pickRate: 0.99,
			sampleSize: 29,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 300,
			mode: "TC",
			pickRate: 0.9,
			sampleSize: 40,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT - 86_400,
			weaponId: 400,
			pickRate: 0.9,
			sampleSize: 40,
		});

		const { status, body } = await fetchOverview();

		expect(status).toBe(200);
		expect(body.snapshotAt).toBe(SNAPSHOT_AT);
		expect(body.weapons).toEqual([
			{
				weaponId: 41,
				pickRate: 0.5,
				winRate: 0.45,
				averagePlacement: null,
				sampleSize: 40,
				tierDistribution: {},
				buildCount: 0,
			},
			{
				weaponId: 40,
				pickRate: 0.25,
				winRate: 0.5,
				averagePlacement: 0.2,
				sampleSize: 40,
				tierDistribution: { GOLD: 40 },
				buildCount: 2,
			},
		]);
	});

	test("applies explicit slice filters and sort order", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "TC",
			timeframe: "week",
			format: "3v3",
			skill: "GOLD",
			pickRate: 0.2,
			winRate: 0.6,
			sampleSize: 40,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 41,
			mode: "TC",
			timeframe: "week",
			format: "3v3",
			skill: "GOLD",
			pickRate: 0.3,
			winRate: 0.4,
			sampleSize: 40,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 200,
			mode: "TC",
			timeframe: "week",
			format: "3v3",
			skill: "GOLD",
			pickRate: 0.5,
			winRate: 0.55,
			sampleSize: 40,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 300,
			pickRate: 0.9,
			sampleSize: 40,
		});

		const filtered = await fetchOverview(
			"?mode=TC&timeframe=week&format=3v3&skill=GOLD&sort=winRate",
		);
		expect(filtered.body.weapons.map((row) => row.weaponId)).toEqual([
			40, 200, 41,
		]);

		const byName = await fetchOverview(
			"?mode=TC&timeframe=week&format=3v3&skill=GOLD&sort=name",
		);
		expect(byName.body.weapons.map((row) => row.weaponId)).toEqual([
			200, 40, 41,
		]);
	});

	test.each([
		"?mode=TW",
		"?mode=ALL",
		"?timeframe=year",
		"?format=5v5",
		"?skill=MASTER",
		"?sort=popularity",
	])("returns 400 for invalid query %s", async (query) => {
		const { status, body } = await fetchOverview(query);

		expect(status).toBe(400);
		expect(body).toEqual({ error: "Invalid query parameters" });
	});

	test("returns an empty weapons list without snapshots", async () => {
		const { status, body } = await fetchOverview();

		expect(status).toBe(200);
		expect(body).toEqual({ snapshotAt: null, weapons: [] });
	});

	test("ignores unknown query parameters", async () => {
		const { status, body } = await fetchOverview("?somethingElse=1");

		expect(status).toBe(200);
		expect(body).toEqual({ snapshotAt: null, weapons: [] });
	});
});
