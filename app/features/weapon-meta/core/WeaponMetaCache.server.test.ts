import { hoursToMilliseconds } from "date-fns";
import { beforeEach, describe, expect, test } from "vitest";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import { refreshCaches } from "~/features/api-private/core/refresh-caches.server";
import { cache } from "~/utils/cache.server";
import * as WeaponMetaCache from "./WeaponMetaCache.server";

const SNAPSHOT_AT = 1_700_086_400;
const OLD_SNAPSHOT_AT = SNAPSHOT_AT - 86_400;

const filters = {
	mode: "SZ" as const,
	timeframe: "season" as const,
	format: "4v4" as const,
	skill: "ALL" as const,
};

const overviewFilters = { ...filters, sort: "pickRate" as const };

describe("WeaponMetaCache", () => {
	beforeEach(() => {
		WeaponMetaCache.clearWeaponMetaCache();
	});

	test("serves a repeated read from cache until the weapon meta cache is cleared", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: OLD_SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.25,
		});

		const first = await WeaponMetaCache.findWeaponMetaOverview(overviewFilters);
		expect(first).toMatchObject({
			snapshotAt: OLD_SNAPSHOT_AT,
			weapons: [{ weaponId: 40, pickRate: 0.25 }],
		});
		expect(cache.has("weapon-meta:overview:SZ:season:4v4:ALL:pickRate")).toBe(
			true,
		);
		expect(
			cache.get("weapon-meta:overview:SZ:season:4v4:ALL:pickRate")?.metadata
				.ttl,
		).toBe(hoursToMilliseconds(12));

		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.75,
		});

		const second =
			await WeaponMetaCache.findWeaponMetaOverview(overviewFilters);
		expect(second.snapshotAt).toBe(OLD_SNAPSHOT_AT);
		expect(second.weapons[0]?.pickRate).toBe(0.25);

		WeaponMetaCache.clearWeaponMetaCache();
		const third = await WeaponMetaCache.findWeaponMetaOverview(overviewFilters);
		expect(third.snapshotAt).toBe(SNAPSHOT_AT);
		expect(third.weapons[0]?.pickRate).toBe(0.75);
	});

	test("clearing the shared cache makes the next read observe repository changes", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: OLD_SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.25,
		});
		await WeaponMetaCache.findWeaponMetaOverview(overviewFilters);

		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.75,
		});
		cache.clear();

		const result =
			await WeaponMetaCache.findWeaponMetaOverview(overviewFilters);
		expect(result.snapshotAt).toBe(SNAPSHOT_AT);
		expect(result.weapons[0]?.pickRate).toBe(0.75);
	});

	test("refreshing the app caches clears weapon meta entries too", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: OLD_SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.25,
		});
		await WeaponMetaCache.findWeaponMetaOverview(overviewFilters);

		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.75,
		});
		await refreshCaches();

		const result =
			await WeaponMetaCache.findWeaponMetaOverview(overviewFilters);
		expect(result.snapshotAt).toBe(SNAPSHOT_AT);
	});

	test("returns empty shapes without snapshots", async () => {
		expect(
			await WeaponMetaCache.findWeaponMetaOverview(overviewFilters),
		).toEqual({ snapshotAt: null, weapons: [] });
		expect(await WeaponMetaCache.findWeaponMetaDetail(40, filters)).toEqual({
			snapshotAt: null,
			stat: null,
		});
		expect(await WeaponMetaCache.findWeaponMetaTrends(40, filters)).toEqual([]);
		expect(
			await WeaponMetaCache.findWeaponMetaComparison([40, 41], filters),
		).toEqual({
			snapshotAt: null,
			weapons: [
				{ weaponId: 40, stat: null, trend: [] },
				{ weaponId: 41, stat: null, trend: [] },
			],
		});
		expect(await WeaponMetaCache.findFormatMetaSlices()).toEqual([]);
	});

	test("detail includes the below-threshold flag without dropping the row", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			sampleSize: 10,
			pickRate: 0.1,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 41,
			sampleSize: 30,
			pickRate: 0.2,
		});

		const low = await WeaponMetaCache.findWeaponMetaDetail(40, filters);
		expect(low.snapshotAt).toBe(SNAPSHOT_AT);
		expect(low.stat).toMatchObject({
			weaponId: 40,
			sampleSize: 10,
			belowThreshold: true,
		});

		const reliable = await WeaponMetaCache.findWeaponMetaDetail(41, filters);
		expect(reliable.stat?.belowThreshold).toBe(false);

		expect(
			(await WeaponMetaCache.findWeaponMetaDetail(200, filters)).stat,
		).toBeNull();
	});

	test("comparison keeps the requested order with stats and trend points", async () => {
		for (const snapshotAt of [OLD_SNAPSHOT_AT, SNAPSHOT_AT]) {
			await WeaponMetaStatsFactory.create({
				snapshotAt,
				weaponId: 40,
				pickRate: 0.3,
				sampleSize: 40,
			});
			await WeaponMetaStatsFactory.create({
				snapshotAt,
				weaponId: 41,
				pickRate: 0.2,
				sampleSize: 40,
			});
		}

		const result = await WeaponMetaCache.findWeaponMetaComparison(
			[41, 40, 200],
			filters,
		);

		expect(result.snapshotAt).toBe(SNAPSHOT_AT);
		expect(result.weapons.map((weapon) => weapon.weaponId)).toEqual([
			41, 40, 200,
		]);
		expect(result.weapons[0]?.stat).toMatchObject({
			weaponId: 41,
			pickRate: 0.2,
			belowThreshold: false,
		});
		expect(result.weapons[0]?.trend.map((point) => point.snapshotAt)).toEqual([
			OLD_SNAPSHOT_AT,
			SNAPSHOT_AT,
		]);
		expect(result.weapons[2]).toEqual({
			weaponId: 200,
			stat: null,
			trend: [],
		});
	});

	test("format slices return reliable ALL-mode season rows of the latest snapshot", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "ALL",
			skill: "ALL",
			sampleSize: 40,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 41,
			mode: "SZ",
			skill: "ALL",
			sampleSize: 40,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 200,
			mode: "ALL",
			skill: "ALL",
			timeframe: "week",
			sampleSize: 40,
		});

		const rows = await WeaponMetaCache.findFormatMetaSlices();

		expect(rows.map((row) => row.weaponId)).toEqual([40]);
	});
});
