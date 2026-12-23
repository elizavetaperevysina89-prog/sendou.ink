import { describe, expect, test } from "vitest";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import type {
	WeaponMetaFormat,
	WeaponMetaSkill,
	WeaponMetaSnapshotRow,
} from "../weapon-meta-types";
import type { UpcomingMetaTournament } from "./UpcomingMeta";
import * as UpcomingMeta from "./UpcomingMeta";

const DAY = 86_400;
const NOW = dateToDatabaseTimestamp(new Date("2026-01-01T00:00:00Z"));

const slice = ({
	weaponId = 40,
	format = "4v4",
	skill = "ALL",
	pickRate = 0.3,
	winRate = 0.5,
	sampleSize = 40,
	mode = "ALL",
}: {
	weaponId?: 40 | 41 | 200 | 1000 | 5000;
	format?: WeaponMetaFormat;
	skill?: WeaponMetaSkill;
	pickRate?: number;
	winRate?: number;
	sampleSize?: number;
	mode?: "ALL" | "SZ";
} = {}): WeaponMetaSnapshotRow => ({
	weaponId,
	mode,
	timeframe: "season",
	format,
	skill,
	pickRate,
	winRate,
	averagePlacement: null,
	sampleSize,
	tierDistribution: {},
	buildCount: 0,
});

const tournament = ({
	tournamentId = 1,
	name = "Cup",
	startsInDays = 5,
	tier = null,
	tentativeTier = null,
	teamSize = 4,
}: {
	tournamentId?: number;
	name?: string;
	startsInDays?: number;
	tier?: UpcomingMetaTournament["tier"];
	tentativeTier?: UpcomingMetaTournament["tier"];
	teamSize?: number | null | undefined;
} = {}): UpcomingMetaTournament => ({
	tournamentId,
	name,
	startsAt: NOW + startsInDays * DAY,
	tier,
	tentativeTier,
	teamSize,
});

describe("UpcomingMeta.buildUpcomingMeta", () => {
	test("uses the confirmed tier bucket over a tentative tier", () => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [tournament({ tier: 3, tentativeTier: 1 })],
			metaSlices: [
				slice({ weaponId: 40, skill: "PLATINUM", pickRate: 0.3 }),
				slice({ weaponId: 41, skill: "LEVIATHAN", pickRate: 0.2 }),
			],
		});

		expect(result).toEqual([
			{
				tournamentId: 1,
				name: "Cup",
				startsAt: NOW + 5 * DAY,
				bucket: "PLATINUM",
				weapons: [{ weaponId: 40, pickRate: 0.3, winRate: 0.5 }],
			},
		]);
	});

	test("uses the tentative tier of an unstarted tournament without a confirmed tier", () => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [tournament({ tier: null, tentativeTier: 2 })],
			metaSlices: [slice({ weaponId: 40, skill: "DIAMOND" })],
		});

		expect(result[0]?.bucket).toBe("DIAMOND");
	});

	test("falls back to ALL when the tournament has neither tier", () => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [tournament({ tier: null, tentativeTier: null })],
			metaSlices: [slice({ weaponId: 40, skill: "ALL" })],
		});

		expect(result[0]?.bucket).toBe("ALL");
	});

	test("falls back to the ALL bucket rows when the resolved bucket has none", () => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [tournament({ tier: 4 })],
			metaSlices: [slice({ weaponId: 41, skill: "ALL", pickRate: 0.2 })],
		});

		expect(result[0]?.bucket).toBe("ALL");
		expect(result[0]?.weapons[0]?.weaponId).toBe(41);
	});

	test("omits tournaments without reliable rows in either bucket", () => {
		expect(
			UpcomingMeta.buildUpcomingMeta({
				now: NOW,
				tournaments: [tournament()],
				metaSlices: [],
			}),
		).toEqual([]);

		expect(
			UpcomingMeta.buildUpcomingMeta({
				now: NOW,
				tournaments: [tournament()],
				metaSlices: [slice({ sampleSize: 10 })],
			}),
		).toEqual([]);
	});

	test.each([
		{
			why: "starts exactly at the horizon end",
			startsInDays: 30,
			listed: true,
		},
		{ why: "starts beyond the horizon", startsInDays: 31, listed: false },
		{ why: "already started", startsInDays: 0, listed: false },
		{ why: "started in the past", startsInDays: -1, listed: false },
	])("$why: listed=$listed", ({ startsInDays, listed }) => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [tournament({ startsInDays })],
			metaSlices: [slice()],
		});

		expect(result).toHaveLength(listed ? 1 : 0);
	});

	test("excludes 1v1 tournaments and keeps tournaments with a default team size", () => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [
				tournament({ tournamentId: 1, teamSize: 1 }),
				tournament({ tournamentId: 2, teamSize: 3 }),
				tournament({ tournamentId: 3, teamSize: undefined }),
			],
			metaSlices: [
				slice({ skill: "ALL" }),
				slice({ format: "3v3", skill: "ALL", weaponId: 41 }),
			],
		});

		expect(result.map((entry) => entry.tournamentId)).toEqual([2, 3]);
		expect(result[0]?.weapons[0]?.weaponId).toBe(41);
		expect(result[1]?.weapons[0]?.weaponId).toBe(40);
	});

	test("lists only the five nearest tournaments", () => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [1, 2, 3, 4, 5, 6].map((day) =>
				tournament({ tournamentId: day, startsInDays: day }),
			),
			metaSlices: [slice()],
		});

		expect(result.map((entry) => entry.tournamentId)).toEqual([1, 2, 3, 4, 5]);
	});

	test("orders weapons by pick rate and drops low-sample ones", () => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [tournament()],
			metaSlices: [
				slice({ weaponId: 40, pickRate: 0.4 }),
				slice({ weaponId: 41, pickRate: 0.3 }),
				slice({ weaponId: 200, pickRate: 0.2 }),
				slice({ weaponId: 5000, pickRate: 0.1 }),
				slice({ weaponId: 1000, pickRate: 0.9, sampleSize: 10 }),
			],
		});

		expect(result[0]?.weapons.map((weapon) => weapon.weaponId)).toEqual([
			40, 41, 200,
		]);
	});

	test("ignores non-ALL mode rows", () => {
		const result = UpcomingMeta.buildUpcomingMeta({
			now: NOW,
			tournaments: [tournament()],
			metaSlices: [slice({ mode: "SZ" })],
		});

		expect(result).toEqual([]);
	});
});
