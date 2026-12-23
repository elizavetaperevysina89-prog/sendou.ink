import { describe, expect, test } from "vitest";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import { wrappedLoader } from "~/utils/Test";
import type { GetWeaponMetaTrendsResponse } from "../schema";
import { loader } from "./weapon-meta.trends";

const trendsLoader = wrappedLoader<Response>({ loader });

const DAY = 86_400;
const SNAPSHOT_AT = dateToDatabaseTimestamp(new Date("2026-05-01T00:00:00Z"));

async function fetchTrends(query: string) {
	const response = await trendsLoader({
		url: `/api/weapon-meta/trends${query}`,
	});

	return {
		status: response.status,
		body: (await response.json()) as GetWeaponMetaTrendsResponse,
	};
}

describe("GET /api/weapon-meta/trends", () => {
	test("returns the weapon's points ordered oldest to newest", async () => {
		for (const snapshotAt of [
			SNAPSHOT_AT - DAY,
			SNAPSHOT_AT - 2 * DAY,
			SNAPSHOT_AT,
		]) {
			await WeaponMetaStatsFactory.create({
				snapshotAt,
				weaponId: 40,
				pickRate: (snapshotAt - SNAPSHOT_AT) / DAY,
				winRate: 0.5,
				averagePlacement: 0.3,
				sampleSize: 40,
			});
		}
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT - 3 * DAY,
			weaponId: 40,
			sampleSize: 29,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "TC",
		});

		const { status, body } = await fetchTrends("?weaponId=40");

		expect(status).toBe(200);
		expect(body).toEqual({
			weaponId: 40,
			points: [
				{
					snapshotAt: SNAPSHOT_AT - 2 * DAY,
					pickRate: -2,
					winRate: 0.5,
					averagePlacement: 0.3,
					sampleSize: 40,
				},
				{
					snapshotAt: SNAPSHOT_AT - DAY,
					pickRate: -1,
					winRate: 0.5,
					averagePlacement: 0.3,
					sampleSize: 40,
				},
				{
					snapshotAt: SNAPSHOT_AT,
					pickRate: 0,
					winRate: 0.5,
					averagePlacement: 0.3,
					sampleSize: 40,
				},
			],
		});
	});

	test("allows a single point", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
		});

		const { body } = await fetchTrends("?weaponId=40");

		expect(body.points).toHaveLength(1);
		expect(body.points[0]?.snapshotAt).toBe(SNAPSHOT_AT);
	});

	test("follows the requested timeframe window", async () => {
		for (const timeframe of ["week", "month"] as const) {
			await WeaponMetaStatsFactory.create({
				snapshotAt: SNAPSHOT_AT - 10 * DAY,
				weaponId: 40,
				timeframe,
			});
			await WeaponMetaStatsFactory.create({
				snapshotAt: SNAPSHOT_AT,
				weaponId: 40,
				timeframe,
			});
		}

		const week = await fetchTrends("?weaponId=40&timeframe=week");
		const month = await fetchTrends("?weaponId=40&timeframe=month");

		expect(week.body.points.map((point) => point.snapshotAt)).toEqual([
			SNAPSHOT_AT,
		]);
		expect(month.body.points.map((point) => point.snapshotAt)).toEqual([
			SNAPSHOT_AT - 10 * DAY,
			SNAPSHOT_AT,
		]);
	});

	test("returns 400 when weaponId is missing or invalid", async () => {
		for (const query of [
			"",
			"?weaponId=",
			"?weaponId=abc",
			"?weaponId=99999",
		]) {
			const { status, body } = await fetchTrends(query);
			expect(status, query).toBe(400);
			expect(body).toEqual({ error: "Invalid query parameters" });
		}
	});

	test("returns empty points without snapshots", async () => {
		const { status, body } = await fetchTrends("?weaponId=40");

		expect(status).toBe(200);
		expect(body).toEqual({ weaponId: 40, points: [] });
	});
});
