import { describe, expect, test } from "vitest";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import { wrappedLoader } from "~/utils/Test";
import type { GetWeaponMetaDetailResponse } from "../schema";
import { loader } from "./weapon-meta.$weaponId";

const detailLoader = wrappedLoader<Response>({ loader });

const SNAPSHOT_AT = 1_700_086_400;

async function fetchDetail(weaponId: string, query = "") {
	const response = await detailLoader({
		params: { weaponId },
		url: `/api/weapon-meta/${weaponId}${query}`,
	});

	return {
		status: response.status,
		body: (await response.json()) as GetWeaponMetaDetailResponse,
	};
}

describe("GET /api/weapon-meta/:weaponId", () => {
	test("returns the weapon's stat from the latest snapshot without a threshold", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.25,
			winRate: 0.5,
			sampleSize: 10,
			tierDistribution: { GOLD: 10 },
			buildCount: 1,
		});

		const { status, body } = await fetchDetail("40");

		expect(status).toBe(200);
		expect(body).toEqual({
			weaponId: 40,
			snapshotAt: SNAPSHOT_AT,
			stat: {
				weaponId: 40,
				pickRate: 0.25,
				winRate: 0.5,
				averagePlacement: null,
				sampleSize: 10,
				tierDistribution: { GOLD: 10 },
				buildCount: 1,
				belowThreshold: true,
			},
		});
	});

	test("flags reliable rows as not below threshold", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 41,
			sampleSize: 30,
		});

		const { body } = await fetchDetail("41");

		expect(body.stat).toMatchObject({
			weaponId: 41,
			sampleSize: 30,
			belowThreshold: false,
		});
	});

	test("applies slice filters", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "SZ",
			pickRate: 0.1,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "TC",
			pickRate: 0.3,
		});

		expect((await fetchDetail("40")).body.stat?.pickRate).toBe(0.1);
		expect((await fetchDetail("40", "?mode=TC")).body.stat?.pickRate).toBe(0.3);
	});

	test("returns a null stat for a valid weapon without data", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
		});

		const { status, body } = await fetchDetail("200");

		expect(status).toBe(200);
		expect(body).toEqual({
			weaponId: 200,
			snapshotAt: SNAPSHOT_AT,
			stat: null,
		});
	});

	test("returns empty shapes without snapshots", async () => {
		const { status, body } = await fetchDetail("40");

		expect(status).toBe(200);
		expect(body).toEqual({ weaponId: 40, snapshotAt: null, stat: null });
	});

	test.each(["99999", "not-a-weapon", ""])(
		"returns 404 for unknown weapon id %s",
		async (weaponId) => {
			await expect(fetchDetail(weaponId)).rejects.toThrow("404");
		},
	);

	test("returns 400 for invalid query parameters", async () => {
		const { status, body } = await fetchDetail("40", "?timeframe=year");

		expect(status).toBe(400);
		expect(body).toEqual({ error: "Invalid query parameters" });
	});
});
