import * as v from "valibot";
import { describe, expect, test } from "vitest";
import * as WeaponMetaSchemas from "./weapon-meta-schemas";

describe("WeaponMetaSchemas.sliceQuerySchema", () => {
	test("applies the shared defaults when parameters are omitted", () => {
		expect(v.parse(WeaponMetaSchemas.sliceQuerySchema, {})).toEqual({
			mode: "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "ALL",
		});
	});

	test("parses explicit values and ignores unknown parameters", () => {
		expect(
			v.parse(WeaponMetaSchemas.sliceQuerySchema, {
				mode: "TC",
				timeframe: "week",
				format: "3v3",
				skill: "GOLD",
				unknown: "ignored",
			}),
		).toEqual({
			mode: "TC",
			timeframe: "week",
			format: "3v3",
			skill: "GOLD",
		});
	});

	test.each([
		{ why: "unknown mode", input: { mode: "TW" } },
		{ why: "ALL is not a query mode", input: { mode: "ALL" } },
		{ why: "unknown timeframe", input: { timeframe: "year" } },
		{ why: "unknown format", input: { format: "5v5" } },
		{ why: "unknown skill", input: { skill: "MASTER" } },
	])("rejects $why", ({ input }) => {
		expect(v.safeParse(WeaponMetaSchemas.sliceQuerySchema, input).success).toBe(
			false,
		);
	});
});

describe("WeaponMetaSchemas.overviewQuerySchema", () => {
	test("defaults the sort to pick rate", () => {
		expect(v.parse(WeaponMetaSchemas.overviewQuerySchema, {})).toMatchObject({
			sort: "pickRate",
		});
	});

	test.each(["pickRate", "winRate", "name"])("accepts sort %s", (sort) => {
		expect(v.parse(WeaponMetaSchemas.overviewQuerySchema, { sort }).sort).toBe(
			sort,
		);
	});

	test("rejects an unknown sort", () => {
		expect(
			v.safeParse(WeaponMetaSchemas.overviewQuerySchema, {
				sort: "popularity",
			}).success,
		).toBe(false);
	});
});

describe("WeaponMetaSchemas.trendsQuerySchema", () => {
	test("requires a valid weapon id", () => {
		expect(
			v.parse(WeaponMetaSchemas.trendsQuerySchema, { weaponId: "40" }),
		).toMatchObject({ weaponId: 40 });

		expect(v.safeParse(WeaponMetaSchemas.trendsQuerySchema, {}).success).toBe(
			false,
		);
		expect(
			v.safeParse(WeaponMetaSchemas.trendsQuerySchema, { weaponId: "99999" })
				.success,
		).toBe(false);
		expect(
			v.safeParse(WeaponMetaSchemas.trendsQuerySchema, { weaponId: "abc" })
				.success,
		).toBe(false);
	});
});

describe("WeaponMetaSchemas.comparisonQuerySchema", () => {
	test.each([
		{ why: "two weapons", input: "40,41", expected: [40, 41] },
		{ why: "three weapons", input: "40,41,200", expected: [40, 41, 200] },
		{ why: "surrounding spaces", input: "40, 41", expected: [40, 41] },
	])("parses $why", ({ input, expected }) => {
		expect(
			v.parse(WeaponMetaSchemas.comparisonQuerySchema, { weapons: input })
				.weapons,
		).toEqual(expected);
	});

	test.each([
		{ why: "missing weapons", input: {} },
		{ why: "empty list", input: { weapons: "" } },
		{ why: "one weapon", input: { weapons: "40" } },
		{ why: "four weapons", input: { weapons: "40,41,200,300" } },
		{ why: "duplicates", input: { weapons: "40,40" } },
		{ why: "invalid weapon id", input: { weapons: "40,99999" } },
	])("rejects $why", ({ input }) => {
		expect(
			v.safeParse(WeaponMetaSchemas.comparisonQuerySchema, input).success,
		).toBe(false);
	});
});
