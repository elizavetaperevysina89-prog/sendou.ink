import { describe, expect, test } from "vitest";
import type {
	SendouQSourceRow,
	TournamentSourceRow,
} from "../weapon-meta-types";
import * as WeaponMeta from "./WeaponMeta";

const noBuilds = new Map();

describe("WeaponMeta.pickRate", () => {
	test("weapon's share of all picks in the slice", () => {
		expect(WeaponMeta.pickRate(10, 40)).toBe(0.25);
	});

	test("returns 0 for an empty slice instead of dividing by zero", () => {
		expect(WeaponMeta.pickRate(0, 0)).toBe(0);
	});
});

describe("WeaponMeta.winRate", () => {
	test("share of the weapon's counted maps won", () => {
		expect(WeaponMeta.winRate(3, 4)).toBe(0.75);
	});

	test("returns 0 for a weapon with picks but no wins", () => {
		expect(WeaponMeta.winRate(0, 5)).toBe(0);
	});
});

describe("WeaponMeta.normalizePlacement", () => {
	test("divides placement by participant count", () => {
		expect(WeaponMeta.normalizePlacement(2, 8)).toBe(0.25);
	});

	test("returns null for missing placement or participants", () => {
		expect(WeaponMeta.normalizePlacement(null, 8)).toBeNull();
		expect(WeaponMeta.normalizePlacement(2, null)).toBeNull();
		expect(WeaponMeta.normalizePlacement(2, 0)).toBeNull();
	});
});

describe("WeaponMeta.averagePlacement", () => {
	test("averages the known normalized placements", () => {
		expect(WeaponMeta.averagePlacement([0.1, 0.3])).toBeCloseTo(0.2);
	});

	test("skips null placements and is null when none are known", () => {
		expect(WeaponMeta.averagePlacement([null, 0.2])).toBeCloseTo(0.2);
		expect(WeaponMeta.averagePlacement([])).toBeNull();
		expect(WeaponMeta.averagePlacement([null, null])).toBeNull();
	});
});

describe("WeaponMeta.isBelowThreshold", () => {
	test.each([
		{ why: "29 is below", sampleSize: 29, expected: true },
		{ why: "30 is reliable", sampleSize: 30, expected: false },
		{ why: "31 is reliable", sampleSize: 31, expected: false },
	])("$why", ({ sampleSize, expected }) => {
		expect(WeaponMeta.isBelowThreshold(sampleSize)).toBe(expected);
	});
});

describe("WeaponMeta.buildSnapshotRows", () => {
	test("produces no rows for an empty sample", () => {
		expect(
			WeaponMeta.buildSnapshotRows({
				timeframe: "season",
				sendouq: [],
				tournaments: [],
				buildCounts: noBuilds,
			}),
		).toEqual([]);
	});

	test("splits ALL tier distribution across tiers while a tier row counts its own", () => {
		const sendouq: SendouQSourceRow[] = [
			{ weaponSplId: 40, mode: "SZ", tierName: "GOLD", picks: 5, wins: 3 },
			{ weaponSplId: 40, mode: "SZ", tierName: "IRON", picks: 7, wins: 2 },
		];

		const rows = WeaponMeta.buildSnapshotRows({
			timeframe: "season",
			sendouq,
			tournaments: [],
			buildCounts: noBuilds,
		});

		const all = rowOf(rows, { mode: "SZ", skill: "ALL" });
		expect(all.sampleSize).toBe(12);
		expect(all.tierDistribution).toEqual({ GOLD: 5, IRON: 7 });
		expect(all.winRate).toBeCloseTo(5 / 12);

		const gold = rowOf(rows, { mode: "SZ", skill: "GOLD" });
		expect(gold.sampleSize).toBe(5);
		expect(gold.tierDistribution).toEqual({ GOLD: 5 });

		const iron = rowOf(rows, { mode: "SZ", skill: "IRON" });
		expect(iron.sampleSize).toBe(7);
		expect(iron.tierDistribution).toEqual({ IRON: 7 });
	});

	test("leaves untiered tournament picks out of tierDistribution but keeps them in ALL", () => {
		const tournaments: TournamentSourceRow[] = [
			{
				weaponSplId: 40,
				mode: "SZ",
				tier: null,
				teamSize: 4,
				picks: 3,
				wins: 2,
				placementSum: 0.5,
				placementCount: 1,
			},
		];

		const rows = WeaponMeta.buildSnapshotRows({
			timeframe: "season",
			sendouq: [],
			tournaments,
			buildCounts: noBuilds,
		});

		expect(rows).toHaveLength(2);
		const all = rowOf(rows, { mode: "SZ", skill: "ALL" });
		expect(all.sampleSize).toBe(3);
		expect(all.tierDistribution).toEqual({});
		expect(all.averagePlacement).toBeCloseTo(0.5);
		expect(rowOf(rows, { mode: "ALL", skill: "ALL" }).sampleSize).toBe(3);
	});

	test("maps tournament tiers and team sizes into buckets and formats", () => {
		const tournaments: TournamentSourceRow[] = [
			{
				weaponSplId: 40,
				mode: "SZ",
				tier: 4,
				teamSize: 3,
				picks: 5,
				wins: 3,
				placementSum: 0.6,
				placementCount: 2,
			},
			{
				weaponSplId: 40,
				mode: "SZ",
				tier: 1,
				teamSize: 1,
				picks: 1,
				wins: 1,
				placementSum: 0.1,
				placementCount: 1,
			},
		];

		const rows = WeaponMeta.buildSnapshotRows({
			timeframe: "week",
			sendouq: [],
			tournaments,
			buildCounts: noBuilds,
		});

		expect(rows.every((row) => row.format === "3v3")).toBe(true);
		expect(rows.every((row) => row.timeframe === "week")).toBe(true);
		const gold = rowOf(rows, {
			mode: "SZ",
			format: "3v3",
			skill: "GOLD",
		});
		expect(gold.sampleSize).toBe(5);
		expect(gold.averagePlacement).toBeCloseTo(0.3);
		expect(gold.tierDistribution).toEqual({ GOLD: 5 });
		expect(gold.winRate).toBeCloseTo(3 / 5);
	});

	test("pools ranked modes into the ALL mode slice before dividing", () => {
		const tournaments: TournamentSourceRow[] = [
			{
				weaponSplId: 40,
				mode: "SZ",
				tier: 8,
				teamSize: 4,
				picks: 10,
				wins: 5,
				placementSum: 0.2,
				placementCount: 2,
			},
			{
				weaponSplId: 40,
				mode: "TC",
				tier: 8,
				teamSize: 4,
				picks: 30,
				wins: 3,
				placementSum: 0.4,
				placementCount: 2,
			},
			{
				weaponSplId: 41,
				mode: "TC",
				tier: 8,
				teamSize: 4,
				picks: 10,
				wins: 4,
				placementSum: 0.5,
				placementCount: 1,
			},
		];

		const rows = WeaponMeta.buildSnapshotRows({
			timeframe: "season",
			sendouq: [],
			tournaments,
			buildCounts: noBuilds,
		});

		const allMode = rowOf(rows, {
			weaponId: 40,
			mode: "ALL",
			skill: "ALL",
		});
		expect(allMode.sampleSize).toBe(40);
		expect(allMode.pickRate).toBeCloseTo(40 / 50);
		expect(allMode.winRate).toBeCloseTo(8 / 40);
		expect(allMode.averagePlacement).toBeCloseTo(0.15);

		const sz = rowOf(rows, { weaponId: 40, mode: "SZ", skill: "ALL" });
		expect(sz.sampleSize).toBe(10);
		expect(sz.pickRate).toBe(1);
		expect(sz.winRate).toBeCloseTo(0.5);
	});

	test("pick rates in a slice sum to one", () => {
		const sendouq: SendouQSourceRow[] = [
			{ weaponSplId: 40, mode: "SZ", tierName: null, picks: 10, wins: 0 },
			{ weaponSplId: 41, mode: "SZ", tierName: null, picks: 30, wins: 0 },
		];

		const rows = WeaponMeta.buildSnapshotRows({
			timeframe: "season",
			sendouq,
			tournaments: [],
			buildCounts: noBuilds,
		});
		const szAll = rows.filter(
			(row) => row.mode === "SZ" && row.skill === "ALL",
		);

		expect(szAll).toHaveLength(2);
		expect(szAll.reduce((sum, row) => sum + row.pickRate, 0)).toBeCloseTo(1);
		expect(rowOf(rows, { weaponId: 40, mode: "SZ" }).winRate).toBe(0);
	});

	test("folds alt skins into their canonical weapon and looks up build counts by it", () => {
		const sendouq: SendouQSourceRow[] = [
			{ weaponSplId: 45, mode: "SZ", tierName: null, picks: 4, wins: 2 },
			{ weaponSplId: 40, mode: "SZ", tierName: null, picks: 6, wins: 3 },
		];

		const rows = WeaponMeta.buildSnapshotRows({
			timeframe: "season",
			sendouq,
			tournaments: [],
			buildCounts: new Map([[40, 5]]),
		});

		expect(rows.every((row) => row.weaponId === 40)).toBe(true);
		const sz = rowOf(rows, { mode: "SZ", skill: "ALL" });
		expect(sz.sampleSize).toBe(10);
		expect(sz.buildCount).toBe(5);
	});

	test("build counts add up separately without changing match rates", () => {
		const sendouq: SendouQSourceRow[] = [
			{ weaponSplId: 40, mode: "SZ", tierName: "GOLD", picks: 8, wins: 5 },
		];

		const withoutBuilds = WeaponMeta.buildSnapshotRows({
			timeframe: "season",
			sendouq,
			tournaments: [],
			buildCounts: noBuilds,
		});
		const withBuilds = WeaponMeta.buildSnapshotRows({
			timeframe: "season",
			sendouq,
			tournaments: [],
			buildCounts: new Map([[40, 12]]),
		});

		const before = rowOf(withoutBuilds, { mode: "SZ", skill: "ALL" });
		const after = rowOf(withBuilds, { mode: "SZ", skill: "ALL" });
		expect(before.buildCount).toBe(0);
		expect(after.buildCount).toBe(12);
		expect(after).toMatchObject({
			pickRate: before.pickRate,
			winRate: before.winRate,
			averagePlacement: before.averagePlacement,
			sampleSize: before.sampleSize,
			tierDistribution: before.tierDistribution,
		});
	});

	test("keeps averagePlacement null for slices without tournament placements", () => {
		const sendouq: SendouQSourceRow[] = [
			{ weaponSplId: 40, mode: "SZ", tierName: "GOLD", picks: 4, wins: 1 },
		];

		const rows = WeaponMeta.buildSnapshotRows({
			timeframe: "season",
			sendouq,
			tournaments: [],
			buildCounts: noBuilds,
		});

		expect(rows.every((row) => row.averagePlacement === null)).toBe(true);
	});
});

function rowOf(
	rows: ReturnType<typeof WeaponMeta.buildSnapshotRows>,
	where: Partial<
		Pick<
			ReturnType<typeof WeaponMeta.buildSnapshotRows>[number],
			"weaponId" | "mode" | "format" | "skill"
		>
	>,
) {
	const row = rows.find(
		(candidate) =>
			(where.weaponId === undefined || candidate.weaponId === where.weaponId) &&
			(where.mode === undefined || candidate.mode === where.mode) &&
			(where.format === undefined || candidate.format === where.format) &&
			(where.skill === undefined || candidate.skill === where.skill),
	);
	if (!row) throw new Error(`No row matching ${JSON.stringify(where)}`);

	return row;
}
