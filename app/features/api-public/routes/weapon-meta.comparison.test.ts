import { describe, expect, test } from "vitest";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import { wrappedLoader } from "~/utils/Test";
import type { GetWeaponMetaComparisonResponse } from "../schema";
import { loader } from "./weapon-meta.comparison";

const comparisonLoader = wrappedLoader<Response>({ loader });

const DAY = 86_400;
const SNAPSHOT_AT = dateToDatabaseTimestamp(new Date("2026-05-01T00:00:00Z"));

async function fetchComparison(query: string) {
	const response = await comparisonLoader({
		url: `/api/weapon-meta/comparison${query}`,
	});

	return {
		status: response.status,
		body: (await response.json()) as GetWeaponMetaComparisonResponse,
	};
}

describe("GET /api/weapon-meta/comparison", () => {
	test("returns the requested weapons in order with stats and trends", async () => {
		for (const snapshotAt of [SNAPSHOT_AT - DAY, SNAPSHOT_AT]) {
			await WeaponMetaStatsFactory.create({
				snapshotAt,
				weaponId: 40,
				pickRate: 0.3,
				winRate: 0.5,
				sampleSize: 40,
			});
			await WeaponMetaStatsFactory.create({
				snapshotAt,
				weaponId: 41,
				pickRate: 0.2,
				winRate: 0.45,
				sampleSize: 40,
			});
		}

		const { status, body } = await fetchComparison("?weapons=41,40,200");

		expect(status).toBe(200);
		expect(body.snapshotAt).toBe(SNAPSHOT_AT);
		expect(body.weapons.map((weapon) => weapon.weaponId)).toEqual([
			41, 40, 200,
		]);
		expect(body.weapons[0]?.stat).toMatchObject({
			weaponId: 41,
			pickRate: 0.2,
			belowThreshold: false,
		});
		expect(body.weapons[0]?.trend.map((point) => point.snapshotAt)).toEqual([
			SNAPSHOT_AT - DAY,
			SNAPSHOT_AT,
		]);
		expect(body.weapons[2]).toEqual({
			weaponId: 200,
			stat: null,
			trend: [],
		});
	});

	test("flags low-sample stats and applies slice filters", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "TC",
			sampleSize: 10,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 41,
			mode: "TC",
			sampleSize: 40,
		});

		const { body } = await fetchComparison("?weapons=40,41&mode=TC");

		expect(body.weapons[0]?.stat).toMatchObject({
			sampleSize: 10,
			belowThreshold: true,
		});
		expect(body.weapons[1]?.stat).toMatchObject({
			sampleSize: 40,
			belowThreshold: false,
		});
	});

	test.each([
		"?weapons=40",
		"?weapons=40,41,200,300",
		"?weapons=40,40",
		"?weapons=40,99999",
		"?weapons=abc,40",
		"",
	])("returns 400 for invalid weapons %s", async (query) => {
		const { status, body } = await fetchComparison(query);

		expect(status).toBe(400);
		expect(body).toEqual({ error: "Invalid query parameters" });
	});

	test("returns entries with null stats and empty trends without snapshots", async () => {
		const { status, body } = await fetchComparison("?weapons=40,41");

		expect(status).toBe(200);
		expect(body).toEqual({
			snapshotAt: null,
			weapons: [
				{ weaponId: 40, stat: null, trend: [] },
				{ weaponId: 41, stat: null, trend: [] },
			],
		});
	});
});
