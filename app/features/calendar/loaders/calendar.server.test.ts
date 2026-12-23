import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as CalendarEventFactory from "~/db/seed/factories/CalendarEventFactory";
import * as TournamentFactory from "~/db/seed/factories/TournamentFactory";
import * as TournamentOrganizationFactory from "~/db/seed/factories/TournamentOrganizationFactory";
import * as UserFactory from "~/db/seed/factories/UserFactory";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import { wrappedLoader } from "~/utils/Test";
import { type CalendarLoaderData, loader } from "./calendar.server";

const mocks = vi.hoisted(() => ({
	tentativeTier: null as number | null,
}));

vi.mock(
	"~/features/tournament-organization/core/tentativeTiers.server",
	() => ({
		getTentativeTier: () => mocks.tentativeTier,
		refreshTentativeTiersCache: async () => {},
	}),
);

const calendarLoader = wrappedLoader<CalendarLoaderData>({ loader });
const SNAPSHOT_AT = dateToDatabaseTimestamp(new Date("2026-05-31T00:00:00Z"));
const NOW = new Date("2026-06-01T12:00:00Z");
const DAY = 86_400;

const eventNames = (data: CalendarLoaderData) =>
	data.eventTimes.flatMap((time) => [
		...time.events.shown.map((event) => event.name),
		...time.events.hidden.map((event) => event.name),
	]);

describe("calendar loader default view", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	// the client's shown week (local clock) and the loader's fetched week (server clock) disagree by a
	// full week around the boundary for users ahead of UTC: in Auckland (UTC+13) Monday 2026-01-12
	// 10:00 is still Sunday 21:00 UTC, so the user sees Jan 12–18 but the loader fetched up to ~Jan 13
	test("fetches events for the whole week shown to a user ahead of UTC", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2026-01-11T21:00:00Z"));

		const author = await UserFactory.createRegular();
		await CalendarEventFactory.create({
			authorId: author.id,
			name: "Midweek Cup",
			tags: null,
			startTimes: [dateToDatabaseTimestamp(new Date("2026-01-14T06:00:00Z"))],
		});

		const data = await calendarLoader();

		expect(eventNames(data)).toContain("Midweek Cup");
	});

	test("control: same event is returned once the server clock reaches the same week", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2026-01-12T12:00:00Z"));

		const author = await UserFactory.createRegular();
		await CalendarEventFactory.create({
			authorId: author.id,
			name: "Midweek Cup",
			tags: null,
			startTimes: [dateToDatabaseTimestamp(new Date("2026-01-14T06:00:00Z"))],
		});

		const data = await calendarLoader();

		expect(eventNames(data)).toContain("Midweek Cup");
	});
});

describe("calendar loader upcoming weapon meta", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		mocks.tentativeTier = null;
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test("forecasts upcoming tournaments from the resolved format and skill bucket", async () => {
		const author = await UserFactory.createRegular();
		await seedMetaSlices("4v4", "GOLD", [
			{ weaponId: 40, pickRate: 0.4, winRate: 0.55 },
			{ weaponId: 41, pickRate: 0.2, winRate: 0.45 },
		]);
		await seedMetaSlices("4v4", "ALL", [
			{ weaponId: 200, pickRate: 0.9, winRate: 0.5 },
		]);
		const startsAt = dateToDatabaseTimestamp(new Date("2026-06-11T12:00:00Z"));
		const tournament = await TournamentFactory.create(
			{
				authorId: author.id,
				name: "Upcoming Cup",
				minMembersPerTeam: 4,
				startTimes: [startsAt],
			},
			{ tier: 4 },
		);

		const data = await calendarLoader();

		expect(data.upcomingWeaponMeta).toEqual([
			{
				tournamentId: tournament.id,
				name: "Upcoming Cup",
				url: `/to/${tournament.id}`,
				startsAt,
				bucket: "GOLD",
				weapons: [
					{ weaponId: 40, pickRate: 0.4, winRate: 0.55 },
					{ weaponId: 41, pickRate: 0.2, winRate: 0.45 },
				],
			},
		]);
	});

	test("uses the tentative tier for an untiered unstarted tournament", async () => {
		const author = await UserFactory.createRegular();
		const organization = await TournamentOrganizationFactory.create({
			ownerId: author.id,
		});
		mocks.tentativeTier = 2;
		await seedMetaSlices("4v4", "DIAMOND", [
			{ weaponId: 41, pickRate: 0.4, winRate: 0.55 },
		]);
		const tournament = await TournamentFactory.create({
			authorId: author.id,
			name: "Tentative Cup",
			organizationId: organization.id,
			minMembersPerTeam: 4,
			startTimes: [dateToDatabaseTimestamp(new Date("2026-06-11T12:00:00Z"))],
		});

		const data = await calendarLoader();

		expect(data.upcomingWeaponMeta.map((entry) => entry.tournamentId)).toEqual([
			tournament.id,
		]);
		expect(data.upcomingWeaponMeta[0]?.bucket).toBe("DIAMOND");
	});

	test("falls back to the ALL bucket when the resolved bucket has no rows", async () => {
		const author = await UserFactory.createRegular();
		await seedMetaSlices("4v4", "ALL", [
			{ weaponId: 200, pickRate: 0.4, winRate: 0.55 },
		]);
		const tournament = await TournamentFactory.create(
			{
				authorId: author.id,
				name: "Untiered Cup",
				minMembersPerTeam: 4,
				startTimes: [dateToDatabaseTimestamp(new Date("2026-06-11T12:00:00Z"))],
			},
			{ tier: 4 },
		);

		const data = await calendarLoader();

		expect(data.upcomingWeaponMeta[0]).toMatchObject({
			tournamentId: tournament.id,
			bucket: "ALL",
			weapons: [{ weaponId: 200, pickRate: 0.4, winRate: 0.55 }],
		});
	});

	test("keeps the five nearest tournaments and excludes 1v1 and plain events", async () => {
		const author = await UserFactory.createRegular();
		await seedMetaSlices("4v4", "ALL", [
			{ weaponId: 40, pickRate: 0.4, winRate: 0.55 },
		]);
		const start = dateToDatabaseTimestamp(NOW);
		for (const days of [10, 2, 30, 31, 1, 5, 8, 12]) {
			await TournamentFactory.create({
				authorId: author.id,
				name: `Cup in ${days} days`,
				minMembersPerTeam: 4,
				startTimes: [start + days * DAY],
			});
		}
		await TournamentFactory.create({
			authorId: author.id,
			name: "1v1 Cup",
			minMembersPerTeam: 1,
			startTimes: [start + 3 * DAY],
		});
		await CalendarEventFactory.create({
			authorId: author.id,
			name: "Plain event",
			tags: null,
			startTimes: [start + 3 * DAY],
		});

		const data = await calendarLoader();

		expect(data.upcomingWeaponMeta.map((entry) => entry.name)).toEqual([
			"Cup in 1 days",
			"Cup in 2 days",
			"Cup in 5 days",
			"Cup in 8 days",
			"Cup in 10 days",
		]);
	});

	test("is empty without snapshot data", async () => {
		const author = await UserFactory.createRegular();
		await TournamentFactory.create({
			authorId: author.id,
			name: "Upcoming Cup",
			minMembersPerTeam: 4,
			startTimes: [dateToDatabaseTimestamp(new Date("2026-06-11T12:00:00Z"))],
		});

		const data = await calendarLoader();

		expect(data.upcomingWeaponMeta).toEqual([]);
	});
});

async function seedMetaSlices(
	format: "4v4" | "3v3" | "2v2",
	skill: "ALL" | "GOLD" | "DIAMOND",
	rows: Array<{
		weaponId: MainWeaponId;
		pickRate: number;
		winRate: number;
	}>,
) {
	for (const row of rows) {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: row.weaponId,
			mode: "ALL",
			timeframe: "season",
			format,
			skill,
			pickRate: row.pickRate,
			winRate: row.winRate,
			sampleSize: 40,
		});
	}
}
