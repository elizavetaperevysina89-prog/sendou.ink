import { beforeEach, describe, expect, test } from "vitest";
import * as CalendarEventFactory from "~/db/seed/factories/CalendarEventFactory";
import * as LobbyFactory from "~/db/seed/factories/LobbyFactory";
import * as LobbyReportedWeaponFactory from "~/db/seed/factories/LobbyReportedWeaponFactory";
import * as SQMatchFactory from "~/db/seed/factories/SQMatchFactory";
import * as SQReportedWeaponFactory from "~/db/seed/factories/SQReportedWeaponFactory";
import * as TournamentFactory from "~/db/seed/factories/TournamentFactory";
import * as TournamentOrganizationFactory from "~/db/seed/factories/TournamentOrganizationFactory";
import * as TournamentReportedWeaponFactory from "~/db/seed/factories/TournamentReportedWeaponFactory";
import * as UserFactory from "~/db/seed/factories/UserFactory";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import { db } from "~/db/sql";
import { FULL_GROUP_SIZE } from "~/features/sendouq/q-constants";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import type { TimeframeWindow } from "./core/TrendWindows";
import * as WeaponMetaRepository from "./WeaponMetaRepository.server";
import type { WeaponMetaSnapshotRow } from "./weapon-meta-types";

const CREATED_AT = new Date("2026-05-01T12:00:00Z");
const CREATED_TS = dateToDatabaseTimestamp(CREATED_AT);
const WINDOW: TimeframeWindow = {
	startsAt: CREATED_TS - 3600,
	endsAt: CREATED_TS + 3600,
	endsInclusive: false,
};
const SNAPSHOT_AT = 1_700_086_400;
const OLD_SNAPSHOT_AT = SNAPSHOT_AT - 86_400;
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
const alphaUserIds = () => users.ids(FULL_GROUP_SIZE);
const bravoUserIds = () =>
	users.ids(FULL_GROUP_SIZE * 2).slice(FULL_GROUP_SIZE);

describe("WeaponMetaRepository", () => {
	beforeEach(async () => {
		await users.create(FULL_GROUP_SIZE * 2);
	});

	test("inserted rows round-trip with tierDistribution parsed and null averagePlacement kept", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: 1_700_000_000,
			weaponId: 40,
			mode: "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "ALL",
			pickRate: 0.5,
			winRate: 0.25,
			averagePlacement: null,
			sampleSize: 10,
			tierDistribution: { GOLD: 10 },
			buildCount: 3,
		});

		const rows = await db.selectFrom("WeaponMetaStats").selectAll().execute();

		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			snapshotAt: 1_700_000_000,
			weaponId: 40,
			mode: "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "ALL",
			pickRate: 0.5,
			winRate: 0.25,
			averagePlacement: null,
			sampleSize: 10,
			tierDistribution: { GOLD: 10 },
			buildCount: 3,
		});
	});
});

describe("WeaponMetaRepository.aggregateSendouQPicks", () => {
	beforeEach(async () => {
		await users.create(FULL_GROUP_SIZE * 2);
	});

	test("sums picks and wins per mode and group tier, excluding maps without a winner", async () => {
		const match = await SQMatchFactory.create(
			{
				alphaUserIds: alphaUserIds(),
				bravoUserIds: bravoUserIds(),
				groupTier: { name: "DIAMOND", isPlus: false },
			},
			{ isConcluded: true, createdAt: CREATED_AT },
		);

		await reportSQWeapons([
			...[0, 1, 2, 3].map((mapIndex) => ({
				groupMatchId: match.id,
				mapIndex,
				userId: users.id(1),
				weaponSplId: 40 as MainWeaponId,
			})),
			...[0, 1, 2, 3].map((mapIndex) => ({
				groupMatchId: match.id,
				mapIndex,
				userId: users.id(5),
				weaponSplId: 41 as MainWeaponId,
			})),
			{
				groupMatchId: match.id,
				mapIndex: 4,
				userId: users.id(1),
				weaponSplId: 45 as MainWeaponId,
			},
		]);

		const rows = await WeaponMetaRepository.aggregateSendouQPicks(WINDOW);

		expect(rows).toHaveLength(8);
		for (const mode of ["SZ", "TC", "RM", "CB"] as const) {
			expect(rows).toContainEqual({
				weaponSplId: 40,
				mode,
				tierName: "DIAMOND",
				picks: 1,
				wins: 1,
			});
			expect(rows).toContainEqual({
				weaponSplId: 41,
				mode,
				tierName: "DIAMOND",
				picks: 1,
				wins: 0,
			});
		}
		expect(rows.some((row) => row.weaponSplId === 45)).toBe(false);
	});

	test("ignores scanner-ingested weapons", async () => {
		const match = await SQMatchFactory.create(
			{
				alphaUserIds: alphaUserIds(),
				bravoUserIds: bravoUserIds(),
			},
			{ isConcluded: true, createdAt: CREATED_AT },
		);
		await reportSQWeapons([
			{
				groupMatchId: match.id,
				mapIndex: 0,
				userId: users.id(1),
				weaponSplId: 40,
			},
		]);
		// biome-ignore lint/plugin: scanner weapons are written by ScannerIngestRepository from a full ingested scan; this fixture only needs the link column set
		const ingested = await db
			.insertInto("IngestedMatch")
			.values({
				data: JSON.stringify({}),
				matchHash: "weapon-meta-scanner-test",
			})
			.returning("id")
			.executeTakeFirstOrThrow();
		// biome-ignore lint/plugin: see above
		await db
			.insertInto("ReportedWeapon")
			.values({
				groupMatchId: match.id,
				mapIndex: 0,
				userId: users.id(2),
				weaponSplId: 41,
				ingestedMatchId: ingested.id,
				createdAt: CREATED_TS,
			})
			.execute();

		const rows = await WeaponMetaRepository.aggregateSendouQPicks(WINDOW);

		expect(rows).toEqual([
			{
				weaponSplId: 40,
				mode: "SZ",
				tierName: "GOLD",
				picks: 1,
				wins: 1,
			},
		]);
	});

	test("ignores lobby weapons", async () => {
		const lobby = await LobbyFactory.create(
			{
				hostUserId: users.id(1),
				startsAt: dateToDatabaseTimestamp(new Date(Date.now() - 3_600_000)),
			},
			{
				signedUpUserIds: users.ids(8).slice(1),
				checkedInUserIds: users.ids(8),
				playedSetCount: 1,
			},
		);
		const set = await db
			.selectFrom("LobbySet")
			.select("id")
			.where("lobbyId", "=", lobby.id)
			.orderBy("id", "asc")
			.executeTakeFirstOrThrow();
		await LobbyReportedWeaponFactory.create({
			lobbySetId: set.id,
			mapIndex: 0,
			userId: users.id(1),
			weaponSplId: 40,
		});

		expect(await WeaponMetaRepository.aggregateSendouQPicks(WINDOW)).toEqual(
			[],
		);
	});

	test("counts a membership added after the match was created only once", async () => {
		const match = await SQMatchFactory.create(
			{
				alphaUserIds: alphaUserIds(),
				bravoUserIds: bravoUserIds(),
			},
			{ isConcluded: true, createdAt: CREATED_AT },
		);
		await reportSQWeapons([
			{
				groupMatchId: match.id,
				mapIndex: 0,
				userId: users.id(1),
				weaponSplId: 40,
			},
		]);
		// biome-ignore lint/plugin: no production write leaves one player in two groups' memberships; the guard is what this fixture exercises
		await db
			.insertInto("GroupMember")
			.values({
				groupId: match.bravoGroup.id,
				userId: users.id(1),
				addedByUserId: null,
				missedReadyCheckAt: null,
				note: null,
				tierName: null,
				createdAt: CREATED_TS + 10,
			})
			.execute();

		const rows = await WeaponMetaRepository.aggregateSendouQPicks(WINDOW);

		expect(rows).toEqual([
			{
				weaponSplId: 40,
				mode: "SZ",
				tierName: "GOLD",
				picks: 1,
				wins: 1,
			},
		]);
	});

	test("applies the window's inclusive and exclusive end", async () => {
		const match = await SQMatchFactory.create(
			{
				alphaUserIds: alphaUserIds(),
				bravoUserIds: bravoUserIds(),
			},
			{ isConcluded: true, createdAt: CREATED_AT },
		);
		await reportSQWeapons([
			{
				groupMatchId: match.id,
				mapIndex: 0,
				userId: users.id(1),
				weaponSplId: 40,
			},
		]);

		expect(
			await WeaponMetaRepository.aggregateSendouQPicks({
				startsAt: CREATED_TS,
				endsAt: CREATED_TS + 1,
				endsInclusive: false,
			}),
		).toHaveLength(1);
		expect(
			await WeaponMetaRepository.aggregateSendouQPicks({
				startsAt: CREATED_TS,
				endsAt: CREATED_TS,
				endsInclusive: false,
			}),
		).toEqual([]);
		expect(
			await WeaponMetaRepository.aggregateSendouQPicks({
				startsAt: CREATED_TS,
				endsAt: CREATED_TS,
				endsInclusive: true,
			}),
		).toHaveLength(1);
	});
});

describe("WeaponMetaRepository.aggregateTournamentPicks", () => {
	beforeEach(async () => {
		await users.create(FULL_GROUP_SIZE * 2);
	});

	test("groups finalized picks by tier and team size with normalized placements summed", async () => {
		const tournament = await createTournament({
			teamRosters: [users.ids(3), users.ids(6).slice(3)],
			tier: 4,
			minMembersPerTeam: 3,
		});
		const matchId = tournament.matches[0]!.id;
		await reportTournamentWeapons([
			{
				tournamentMatchId: matchId,
				mapIndex: 0,
				userId: users.id(1),
				weaponSplId: 40,
			},
			{
				tournamentMatchId: matchId,
				mapIndex: 0,
				userId: users.id(4),
				weaponSplId: 40,
			},
			{
				tournamentMatchId: matchId,
				mapIndex: 4,
				userId: users.id(1),
				weaponSplId: 200,
			},
		]);

		const rows = await WeaponMetaRepository.aggregateTournamentPicks(WINDOW);

		expect(rows).toEqual([
			{
				weaponSplId: 40,
				mode: "SZ",
				tier: 4,
				teamSize: 3,
				picks: 2,
				wins: 1,
				placementSum: expect.closeTo(1.5),
				placementCount: 2,
			},
		]);
	});

	test("computes wins from the game's winner team", async () => {
		const tournament = await createTournament({
			teamRosters: [users.ids(2), users.ids(4).slice(2)],
			tier: 8,
			minMembersPerTeam: 2,
		});
		const matchId = tournament.matches[0]!.id;
		const game = await db
			.selectFrom("TournamentMatchGameResult")
			.innerJoin(
				"TournamentMatchGameResultParticipant",
				"TournamentMatchGameResultParticipant.matchGameResultId",
				"TournamentMatchGameResult.id",
			)
			.select([
				"TournamentMatchGameResult.winnerTeamId",
				"TournamentMatchGameResultParticipant.userId",
				"TournamentMatchGameResultParticipant.tournamentTeamId",
			])
			.where("TournamentMatchGameResult.matchId", "=", matchId)
			.where("TournamentMatchGameResult.number", "=", 1)
			.execute();
		const winner = game.find(
			(row) => row.tournamentTeamId === row.winnerTeamId,
		)!;
		const loser = game.find(
			(row) => row.tournamentTeamId !== row.winnerTeamId,
		)!;
		await reportTournamentWeapons([
			{
				tournamentMatchId: matchId,
				mapIndex: 0,
				userId: winner.userId,
				weaponSplId: 40,
			},
			{
				tournamentMatchId: matchId,
				mapIndex: 0,
				userId: loser.userId,
				weaponSplId: 41,
			},
		]);

		const rows = await WeaponMetaRepository.aggregateTournamentPicks(WINDOW);

		expect(rows).toContainEqual(
			expect.objectContaining({ weaponSplId: 40, picks: 1, wins: 1 }),
		);
		expect(rows).toContainEqual(
			expect.objectContaining({ weaponSplId: 41, picks: 1, wins: 0 }),
		);
	});

	test("excludes unfinalized tournaments", async () => {
		const tournament = await createTournament({
			teamRosters: [users.ids(2), users.ids(4).slice(2)],
			tier: 4,
			minMembersPerTeam: 2,
			finalized: false,
		});
		await reportTournamentWeapons([
			{
				tournamentMatchId: tournament.matches[0]!.id,
				mapIndex: 0,
				userId: users.id(1),
				weaponSplId: 40,
			},
		]);

		expect(await WeaponMetaRepository.aggregateTournamentPicks(WINDOW)).toEqual(
			[],
		);
	});

	test("excludes test tournaments", async () => {
		const tournament = await createTournament({
			teamRosters: [users.ids(2), users.ids(4).slice(2)],
			tier: 4,
			minMembersPerTeam: 2,
			isTest: true,
		});
		await reportTournamentWeapons([
			{
				tournamentMatchId: tournament.matches[0]!.id,
				mapIndex: 0,
				userId: users.id(1),
				weaponSplId: 40,
			},
		]);

		expect(await WeaponMetaRepository.aggregateTournamentPicks(WINDOW)).toEqual(
			[],
		);
	});

	test("keeps 3v3 and 2v2 tournaments apart by tier and team size", async () => {
		const threeVsThree = await createTournament({
			teamRosters: [users.ids(3), users.ids(6).slice(3)],
			tier: 4,
			minMembersPerTeam: 3,
		});
		const twoVsTwo = await createTournament({
			teamRosters: [users.ids(2), users.ids(4).slice(2)],
			tier: 8,
			minMembersPerTeam: 2,
		});
		await reportTournamentWeapons([
			{
				tournamentMatchId: threeVsThree.matches[0]!.id,
				mapIndex: 0,
				userId: users.id(1),
				weaponSplId: 40,
			},
			{
				tournamentMatchId: twoVsTwo.matches[0]!.id,
				mapIndex: 0,
				userId: users.id(3),
				weaponSplId: 40,
			},
		]);

		const rows = await WeaponMetaRepository.aggregateTournamentPicks(WINDOW);

		expect(rows).toHaveLength(2);
		expect(rows).toContainEqual(
			expect.objectContaining({ tier: 4, teamSize: 3, picks: 1 }),
		);
		expect(rows).toContainEqual(
			expect.objectContaining({ tier: 8, teamSize: 2, picks: 1 }),
		);
	});
});

describe("WeaponMetaRepository read queries", () => {
	beforeEach(async () => {
		await users.create(FULL_GROUP_SIZE * 2);
	});

	test("findLatestSnapshotAt returns the newest snapshot day or null", async () => {
		expect(await WeaponMetaRepository.findLatestSnapshotAt()).toBeNull();

		await WeaponMetaStatsFactory.create({ snapshotAt: OLD_SNAPSHOT_AT });
		await WeaponMetaStatsFactory.create({ snapshotAt: SNAPSHOT_AT });

		expect(await WeaponMetaRepository.findLatestSnapshotAt()).toBe(SNAPSHOT_AT);
	});

	test("findOverview filters by slice and threshold and sorts by pick rate, win rate or name", async () => {
		await seedStat({
			weaponId: 41,
			pickRate: 0.2,
			winRate: 0.7,
			sampleSize: 40,
		});
		await seedStat({
			weaponId: 40,
			pickRate: 0.5,
			winRate: 0.4,
			sampleSize: 40,
		});
		await seedStat({
			weaponId: 200,
			pickRate: 0.3,
			winRate: 0.6,
			sampleSize: 40,
		});
		await seedStat({
			weaponId: 1000,
			pickRate: 0.9,
			winRate: 0.9,
			sampleSize: 29,
		});
		await seedStat({
			weaponId: 300,
			pickRate: 0.4,
			mode: "TC",
			sampleSize: 40,
		});
		await seedStat({
			weaponId: 300,
			pickRate: 0.4,
			snapshotAt: OLD_SNAPSHOT_AT,
			sampleSize: 40,
		});
		await seedStat({
			weaponId: 300,
			pickRate: 0.4,
			timeframe: "week",
			sampleSize: 40,
		});
		await seedStat({
			weaponId: 300,
			pickRate: 0.4,
			format: "3v3",
			sampleSize: 40,
		});
		await seedStat({
			weaponId: 300,
			pickRate: 0.4,
			skill: "GOLD",
			sampleSize: 40,
		});

		const filters = {
			mode: "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "ALL",
			snapshotAt: SNAPSHOT_AT,
		} as const;

		const byPickRate = await WeaponMetaRepository.findOverview({
			...filters,
			sort: "pickRate",
		});
		expect(byPickRate.map((row) => row.weaponId)).toEqual([40, 200, 41]);

		const byWinRate = await WeaponMetaRepository.findOverview({
			...filters,
			sort: "winRate",
		});
		expect(byWinRate.map((row) => row.weaponId)).toEqual([41, 200, 40]);

		const byName = await WeaponMetaRepository.findOverview({
			...filters,
			sort: "name",
		});
		expect(byName.map((row) => row.weaponId)).toEqual([200, 40, 41]);
	});

	test("findOverview returns an empty list without rows", async () => {
		expect(
			await WeaponMetaRepository.findOverview({
				mode: "SZ",
				timeframe: "season",
				format: "4v4",
				skill: "ALL",
				sort: "pickRate",
				snapshotAt: SNAPSHOT_AT,
			}),
		).toEqual([]);
	});

	test("findWeaponStat returns low-sample rows without a threshold and null when absent", async () => {
		await seedStat({
			snapshotAt: OLD_SNAPSHOT_AT,
			weaponId: 40,
			pickRate: 0.9,
			sampleSize: 40,
		});
		await seedStat({
			weaponId: 40,
			pickRate: 0.25,
			sampleSize: 10,
		});

		const stat = await WeaponMetaRepository.findWeaponStat({
			weaponId: 40,
			mode: "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "ALL",
			snapshotAt: SNAPSHOT_AT,
		});

		expect(stat).toMatchObject({
			weaponId: 40,
			pickRate: 0.25,
			sampleSize: 10,
		});
		expect(
			await WeaponMetaRepository.findWeaponStat({
				weaponId: 41,
				mode: "SZ",
				timeframe: "season",
				format: "4v4",
				skill: "ALL",
				snapshotAt: SNAPSHOT_AT,
			}),
		).toBeNull();
	});

	test("findWeaponSlices returns the latest snapshot's slices of one weapon", async () => {
		await seedStat({ weaponId: 40, mode: "SZ", skill: "ALL" });
		await seedStat({ weaponId: 40, mode: "TC", skill: "GOLD" });
		await seedStat({
			weaponId: 40,
			mode: "SZ",
			skill: "ALL",
			snapshotAt: OLD_SNAPSHOT_AT,
		});
		await seedStat({ weaponId: 41, mode: "SZ", skill: "ALL" });
		await seedStat({
			weaponId: 40,
			mode: "SZ",
			skill: "ALL",
			timeframe: "week",
		});
		await seedStat({ weaponId: 40, mode: "SZ", skill: "ALL", format: "3v3" });

		const rows = await WeaponMetaRepository.findWeaponSlices({
			weaponId: 40,
			timeframe: "season",
			format: "4v4",
		});

		expect(rows.map((row) => `${row.mode}:${row.skill}`)).toEqual([
			"SZ:ALL",
			"TC:GOLD",
		]);
	});

	test("findTrends filters by the window and threshold, ascending by snapshot day", async () => {
		const window: TimeframeWindow = {
			startsAt: SNAPSHOT_AT - 2 * DAY,
			endsAt: SNAPSHOT_AT,
			endsInclusive: true,
		};
		for (const snapshotAt of [
			SNAPSHOT_AT - 3 * DAY,
			SNAPSHOT_AT - 2 * DAY,
			SNAPSHOT_AT,
		]) {
			await seedStat({
				snapshotAt,
				weaponId: 40,
				pickRate: (snapshotAt - SNAPSHOT_AT) / DAY,
			});
		}
		await seedStat({
			snapshotAt: SNAPSHOT_AT - DAY,
			weaponId: 40,
			sampleSize: 29,
			pickRate: 0.99,
		});
		await seedStat({
			snapshotAt: SNAPSHOT_AT - DAY,
			weaponId: 40,
			mode: "TC",
		});

		const points = await WeaponMetaRepository.findTrends({
			weaponId: 40,
			mode: "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "ALL",
			window,
		});

		expect(points.map((point) => point.snapshotAt)).toEqual([
			SNAPSHOT_AT - 2 * DAY,
			SNAPSHOT_AT,
		]);
		expect(points.every((point) => point.sampleSize >= 30)).toBe(true);
	});

	test("findTrends is empty without snapshots", async () => {
		expect(
			await WeaponMetaRepository.findTrends({
				weaponId: 40,
				mode: "SZ",
				timeframe: "season",
				format: "4v4",
				skill: "ALL",
				window: {
					startsAt: SNAPSHOT_AT - DAY,
					endsAt: SNAPSHOT_AT,
					endsInclusive: true,
				},
			}),
		).toEqual([]);
	});

	test("findFormatSlices returns reliable ALL-mode rows of the latest snapshot", async () => {
		await seedStat({ weaponId: 40, mode: "ALL", skill: "ALL" });
		await seedStat({
			weaponId: 41,
			mode: "ALL",
			skill: "GOLD",
			format: "3v3",
		});
		await seedStat({ weaponId: 200, mode: "SZ", skill: "ALL" });
		await seedStat({
			weaponId: 1000,
			mode: "ALL",
			skill: "ALL",
			sampleSize: 29,
		});
		await seedStat({
			weaponId: 300,
			mode: "ALL",
			skill: "ALL",
			timeframe: "week",
		});
		await seedStat({
			weaponId: 400,
			mode: "ALL",
			skill: "ALL",
			snapshotAt: OLD_SNAPSHOT_AT,
		});

		const rows = await WeaponMetaRepository.findFormatSlices({
			timeframe: "season",
		});

		expect(rows.map((row) => row.weaponId).sort((a, b) => a - b)).toEqual([
			40, 41,
		]);
		expect(rows.every((row) => row.mode === "ALL")).toBe(true);
	});

	test("findFormatSlices is empty without snapshots", async () => {
		expect(
			await WeaponMetaRepository.findFormatSlices({ timeframe: "season" }),
		).toEqual([]);
	});

	test("findUpcomingTournaments returns unfinalized non-test tournaments in (from, to]", async () => {
		const org = await TournamentOrganizationFactory.create({
			ownerId: users.id(1),
		});
		const from = dateToDatabaseTimestamp(new Date("2026-06-01T00:00:00Z"));
		const to = from + 7 * DAY;
		const upcoming = await TournamentFactory.create(
			{
				authorId: users.id(1),
				name: "Upcoming Cup",
				organizationId: org.id,
				startTimes: [from + DAY],
				minMembersPerTeam: 3,
			},
			{ tier: 4 },
		);
		await TournamentFactory.create(
			{
				authorId: users.id(1),
				name: "At the start boundary",
				startTimes: [from],
			},
			{ tier: 4 },
		);
		await TournamentFactory.create({
			authorId: users.id(1),
			name: "Past the end",
			startTimes: [to + 1],
		});
		await TournamentFactory.create({
			authorId: users.id(1),
			name: "Already started",
			startTimes: [from - 1],
		});
		await CalendarEventFactory.create({
			authorId: users.id(1),
			name: "Plain event",
			startTimes: [from + DAY],
		});
		const finalized = await TournamentFactory.createPlayed(
			{
				authorId: users.id(1),
				name: "Finalized",
				startTimes: [from + DAY],
				minMembersPerTeam: 1,
			},
			{
				teamRosters: [users.ids(1), users.ids(2).slice(1)],
				playedOut: "all",
			},
		);
		expect(finalized.id).toBeGreaterThan(0);
		const testTournament = await TournamentFactory.createPlayed(
			{
				authorId: users.id(1),
				name: "Test",
				startTimes: [from + DAY],
				isTest: true,
				minMembersPerTeam: 1,
			},
			{
				teamRosters: [users.ids(1), users.ids(2).slice(1)],
				playedOut: "all",
			},
		);
		expect(testTournament.id).toBeGreaterThan(0);
		const atEndBoundary = await TournamentFactory.create({
			authorId: users.id(1),
			name: "At the end boundary",
			startTimes: [to],
		});

		const rows = await WeaponMetaRepository.findUpcomingTournaments({
			from,
			to,
		});

		expect(rows.map((row) => row.name)).toEqual([
			"Upcoming Cup",
			"At the end boundary",
		]);
		expect(rows[0]).toMatchObject({
			id: upcoming.id,
			organizationId: org.id,
			startsAt: from + DAY,
			tier: 4,
		});
		expect(rows[0]?.settings.minMembersPerTeam).toBe(3);
		expect(rows[1]?.id).toBe(atEndBoundary.id);
	});

	test("findUpcomingTournaments is empty when none match", async () => {
		expect(
			await WeaponMetaRepository.findUpcomingTournaments({
				from: 1_700_000_000,
				to: 1_700_086_400,
			}),
		).toEqual([]);
	});
});

async function reportSQWeapons(
	reports: Array<{
		groupMatchId: number;
		mapIndex: number;
		userId: number;
		weaponSplId: MainWeaponId;
	}>,
) {
	await SQReportedWeaponFactory.createMany(reports.length, (index) => {
		const report = reports[index]!;
		return {
			groupMatchId: report.groupMatchId,
			mapIndex: report.mapIndex,
			userId: report.userId,
			weaponSplId: report.weaponSplId,
		};
	});
}

async function reportTournamentWeapons(
	reports: Array<{
		tournamentMatchId: number;
		mapIndex: number;
		userId: number;
		weaponSplId: MainWeaponId;
	}>,
) {
	await TournamentReportedWeaponFactory.createMany(reports.length, (index) => {
		const report = reports[index]!;
		return {
			tournamentMatchId: report.tournamentMatchId,
			mapIndex: report.mapIndex,
			userId: report.userId,
			weaponSplId: report.weaponSplId,
			createdAt: CREATED_TS,
		};
	});
}

async function createTournament({
	teamRosters,
	tier,
	minMembersPerTeam,
	finalized = true,
	isTest = false,
}: {
	teamRosters: number[][];
	tier: 4 | 8;
	minMembersPerTeam: number;
	finalized?: boolean;
	isTest?: boolean;
}) {
	return TournamentFactory.createPlayed(
		{
			authorId: users.id(1),
			minMembersPerTeam,
			startTimes: [CREATED_TS],
			isTest,
		},
		{
			teamRosters,
			playedOut: finalized ? "all" : 0,
			tier,
			maps: ROUND_MAPS,
		},
	);
}

async function seedStat(
	overrides: Partial<WeaponMetaSnapshotRow & { snapshotAt: number }> = {},
) {
	await WeaponMetaStatsFactory.create({
		snapshotAt: SNAPSHOT_AT,
		weaponId: 40,
		mode: "SZ",
		timeframe: "season",
		format: "4v4",
		skill: "ALL",
		pickRate: 0.25,
		winRate: 0.5,
		averagePlacement: null,
		sampleSize: 40,
		tierDistribution: {},
		buildCount: 0,
		...overrides,
	});
}
