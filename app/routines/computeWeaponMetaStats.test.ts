import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as BuildFactory from "~/db/seed/factories/BuildFactory";
import * as SQMatchFactory from "~/db/seed/factories/SQMatchFactory";
import * as SQReportedWeaponFactory from "~/db/seed/factories/SQReportedWeaponFactory";
import * as TournamentFactory from "~/db/seed/factories/TournamentFactory";
import * as TournamentReportedWeaponFactory from "~/db/seed/factories/TournamentReportedWeaponFactory";
import * as UserFactory from "~/db/seed/factories/UserFactory";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import { db } from "~/db/sql";
import { FULL_GROUP_SIZE } from "~/features/sendouq/q-constants";
import { snapshotDayStart } from "~/features/weapon-meta/core/TrendWindows";
import {
	clearWeaponMetaCache,
	findWeaponMetaDetail,
} from "~/features/weapon-meta/core/WeaponMetaCache.server";
import type { WeaponMetaSnapshotRow } from "~/features/weapon-meta/weapon-meta-types";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import { ComputeWeaponMetaStatsRoutine } from "./computeWeaponMetaStats";

const NOW = new Date("2026-05-01T12:00:00Z");
const DAY = 86_400;
const ROUND_MAPS = {
	count: 7,
	type: "BEST_OF" as const,
	list: [
		{ mode: "SZ" as const, stageId: 1 as const },
		{ mode: "TC" as const, stageId: 2 as const },
		{ mode: "RM" as const, stageId: 3 as const },
		{ mode: "CB" as const, stageId: 4 as const },
		{ mode: "SZ" as const, stageId: 5 as const },
		{ mode: "TC" as const, stageId: 6 as const },
		{ mode: "RM" as const, stageId: 7 as const },
	],
};

const users = UserFactory.pool();

describe("ComputeWeaponMetaStatsRoutine", () => {
	beforeEach(async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		clearWeaponMetaCache();
		await users.create(FULL_GROUP_SIZE * 4);
	});

	afterEach(() => {
		vi.useRealTimers();
		clearWeaponMetaCache();
	});

	test("computes every mode, format, timeframe and skill dimension", async () => {
		await seedSourceData();

		expect(await ComputeWeaponMetaStatsRoutine.run()).toBe(true);

		const snapshotAt = snapshotDayStart(NOW);
		const rows = await db
			.selectFrom("WeaponMetaStats")
			.selectAll()
			.where("snapshotAt", "=", snapshotAt)
			.execute();

		expect(rows.length).toBeGreaterThan(0);
		expect(new Set(rows.map((row) => row.mode))).toEqual(
			new Set(["SZ", "TC", "RM", "CB", "ALL"]),
		);
		expect(new Set(rows.map((row) => row.format))).toEqual(
			new Set(["4v4", "3v3", "2v2"]),
		);
		expect(new Set(rows.map((row) => row.timeframe))).toEqual(
			new Set(["week", "month", "season"]),
		);
		expect(new Set(rows.map((row) => row.skill))).toEqual(
			new Set(["ALL", "GOLD", "IRON"]),
		);

		const seasonSzGold = rows.filter(
			(row) =>
				row.timeframe === "season" &&
				row.mode === "SZ" &&
				row.format === "4v4" &&
				row.skill === "GOLD",
		);
		expect(
			seasonSzGold.reduce((sum, row) => sum + row.pickRate, 0),
		).toBeCloseTo(1);
		expect(
			rows.find(
				(row) =>
					row.timeframe === "season" &&
					row.mode === "SZ" &&
					row.format === "4v4" &&
					row.skill === "ALL" &&
					row.weaponId === 40,
			)?.buildCount,
		).toBe(1);
	});

	test("re-running on the same day replaces that day's rows with identical values", async () => {
		await createSendouQMatchWithWeapons({
			alphaUserIds: users.ids(FULL_GROUP_SIZE),
			bravoUserIds: users.ids(FULL_GROUP_SIZE * 2).slice(FULL_GROUP_SIZE),
			weaponSplId: 40,
		});

		expect(await ComputeWeaponMetaStatsRoutine.run()).toBe(true);
		const first = await currentRows();
		expect(first.length).toBeGreaterThan(0);

		expect(await ComputeWeaponMetaStatsRoutine.run()).toBe(true);
		const second = await currentRows();

		expect(second.length).toBe(first.length);
		expect(second.map(snapshotShape)).toEqual(first.map(snapshotShape));
	});

	test("the next day keeps the previous snapshot day's history", async () => {
		await createSendouQMatchWithWeapons({
			alphaUserIds: users.ids(FULL_GROUP_SIZE),
			bravoUserIds: users.ids(FULL_GROUP_SIZE * 2).slice(FULL_GROUP_SIZE),
			weaponSplId: 40,
		});
		expect(await ComputeWeaponMetaStatsRoutine.run()).toBe(true);

		const nextDay = new Date(NOW.getTime() + DAY * 1000);
		vi.setSystemTime(nextDay);
		expect(await ComputeWeaponMetaStatsRoutine.run()).toBe(true);

		const previousDayRows = await db
			.selectFrom("WeaponMetaStats")
			.select("id")
			.where("snapshotAt", "=", snapshotDayStart(NOW))
			.execute();
		const nextDayRows = await db
			.selectFrom("WeaponMetaStats")
			.select("id")
			.where("snapshotAt", "=", snapshotDayStart(nextDay))
			.execute();

		expect(previousDayRows.length).toBeGreaterThan(0);
		expect(nextDayRows.length).toBeGreaterThan(0);
	});

	test("retention keeps the 180-day boundary and removes older snapshots", async () => {
		const snapshotAt = snapshotDayStart(NOW);
		const boundary = snapshotAt - 180 * DAY;
		await WeaponMetaStatsFactory.create({
			snapshotAt: boundary,
			weaponId: 1000,
			mode: "ALL",
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: boundary - DAY,
			weaponId: 1001,
			mode: "ALL",
		});

		expect(await ComputeWeaponMetaStatsRoutine.run()).toBe(true);

		const kept = await db
			.selectFrom("WeaponMetaStats")
			.select("weaponId")
			.where("snapshotAt", "=", boundary)
			.execute();
		const removed = await db
			.selectFrom("WeaponMetaStats")
			.select("weaponId")
			.where("snapshotAt", "=", boundary - DAY)
			.execute();

		expect(kept.map((row) => row.weaponId)).toEqual([1000]);
		expect(removed).toEqual([]);
	});

	test("clears the read cache so the next read observes the new snapshot", async () => {
		await createSendouQMatchWithWeapons({
			alphaUserIds: users.ids(FULL_GROUP_SIZE),
			bravoUserIds: users.ids(FULL_GROUP_SIZE * 2).slice(FULL_GROUP_SIZE),
			weaponSplId: 40,
		});
		expect(await ComputeWeaponMetaStatsRoutine.run()).toBe(true);

		const filters = {
			mode: "SZ" as const,
			timeframe: "season" as const,
			format: "4v4" as const,
			skill: "ALL" as const,
		};
		expect((await findWeaponMetaDetail(41, filters)).stat).toBeNull();

		await createSendouQMatchWithWeapons({
			alphaUserIds: users.ids(12).slice(8),
			bravoUserIds: users.ids(16).slice(12),
			weaponSplId: 41,
		});
		expect(await ComputeWeaponMetaStatsRoutine.run()).toBe(true);

		expect((await findWeaponMetaDetail(41, filters)).stat).toMatchObject({
			weaponId: 41,
			belowThreshold: true,
		});
	});

	test("is registered under its routine name", () => {
		expect(ComputeWeaponMetaStatsRoutine.name).toBe("ComputeWeaponMetaStats");
	});
});

async function seedSourceData() {
	await BuildFactory.create({
		ownerId: users.id(1),
		weaponSplIds: [40],
		isPrivate: 0,
	});
	await createSendouQMatchWithWeapons({
		alphaUserIds: users.ids(FULL_GROUP_SIZE),
		bravoUserIds: users.ids(FULL_GROUP_SIZE * 2).slice(FULL_GROUP_SIZE),
		weaponSplId: 40,
		otherWeaponSplId: 41,
		groupTier: "GOLD",
	});

	const createdAt = dateToDatabaseTimestamp(NOW);
	const threeVsThree = await TournamentFactory.createPlayed(
		{
			authorId: users.id(1),
			minMembersPerTeam: 3,
			startTimes: [createdAt],
		},
		{
			teamRosters: [users.ids(3), users.ids(6).slice(3)],
			playedOut: "all",
			tier: 4,
			maps: ROUND_MAPS,
		},
	);
	await reportTournamentWeapons(
		threeVsThree.matches[0]!.id,
		users.id(1),
		createdAt,
	);
	const twoVsTwo = await TournamentFactory.createPlayed(
		{
			authorId: users.id(1),
			minMembersPerTeam: 2,
			startTimes: [createdAt],
		},
		{
			teamRosters: [users.ids(2), users.ids(4).slice(2)],
			playedOut: "all",
			tier: 8,
			maps: ROUND_MAPS,
		},
	);
	await reportTournamentWeapons(
		twoVsTwo.matches[0]!.id,
		users.id(1),
		createdAt,
	);
}

async function createSendouQMatchWithWeapons({
	alphaUserIds,
	bravoUserIds,
	weaponSplId,
	otherWeaponSplId = weaponSplId,
	groupTier = "GOLD",
}: {
	alphaUserIds: number[];
	bravoUserIds: number[];
	weaponSplId: MainWeaponId;
	otherWeaponSplId?: MainWeaponId;
	groupTier?: "GOLD" | "IRON";
}) {
	const match = await SQMatchFactory.create(
		{
			alphaUserIds,
			bravoUserIds,
			groupTier: { name: groupTier, isPlus: false },
		},
		{ isConcluded: true, createdAt: NOW },
	);

	for (const mapIndex of [0, 1, 2, 3]) {
		await SQReportedWeaponFactory.createMany(2, (index) => ({
			groupMatchId: match.id,
			mapIndex,
			userId: index === 0 ? alphaUserIds[0]! : bravoUserIds[0]!,
			weaponSplId: index === 0 ? weaponSplId : otherWeaponSplId,
		}));
	}
}

async function reportTournamentWeapons(
	matchId: number,
	userId: number,
	createdAt: number,
) {
	await TournamentReportedWeaponFactory.createMany(4, (mapIndex) => ({
		tournamentMatchId: matchId,
		mapIndex,
		userId,
		weaponSplId: 40,
		createdAt,
	}));
}

async function currentRows() {
	return db
		.selectFrom("WeaponMetaStats")
		.selectAll()
		.where("snapshotAt", "=", snapshotDayStart(new Date()))
		.execute();
}

function snapshotShape(row: WeaponMetaSnapshotRow & { snapshotAt: number }) {
	return JSON.stringify({
		snapshotAt: row.snapshotAt,
		weaponId: row.weaponId,
		mode: row.mode,
		timeframe: row.timeframe,
		format: row.format,
		skill: row.skill,
		pickRate: row.pickRate,
		winRate: row.winRate,
		averagePlacement: row.averagePlacement,
		sampleSize: row.sampleSize,
		tierDistribution: row.tierDistribution,
		buildCount: row.buildCount,
	});
}
