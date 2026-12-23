import { beforeEach, describe, expect, test, vi } from "vitest";
import * as TournamentFactory from "~/db/seed/factories/TournamentFactory";
import * as TournamentOrganizationFactory from "~/db/seed/factories/TournamentOrganizationFactory";
import * as UserFactory from "~/db/seed/factories/UserFactory";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { wrappedLoader } from "~/utils/Test";
import { loader } from "./to.$id.info.server";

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

const SNAPSHOT_AT = 1_700_086_400;
const users = UserFactory.pool();
const infoLoader = wrappedLoader<Awaited<ReturnType<typeof loader>>>({
	loader,
});

describe("tournament info loader weapon meta", () => {
	beforeEach(async () => {
		await users.create(1);
		mocks.tentativeTier = null;
	});

	test("uses the tournament format and skill bucket, sorted by pick rate", async () => {
		await seedSlices("3v3", "GOLD", [
			{ weaponId: 40, pickRate: 0.2, winRate: 0.5 },
			{ weaponId: 41, pickRate: 0.4, winRate: 0.6 },
		]);
		await seedSlices("4v4", "GOLD", [
			{ weaponId: 200, pickRate: 0.9, winRate: 0.5 },
		]);
		await seedSlices("3v3", "DIAMOND", [
			{ weaponId: 1000, pickRate: 0.9, winRate: 0.5 },
		]);

		const tournament = await TournamentFactory.create(
			{
				authorId: users.id(1),
				minMembersPerTeam: 3,
				startTimes: [SNAPSHOT_AT],
			},
			{ tier: 4 },
		);

		const data = await infoLoader({ params: { id: String(tournament.id) } });

		expect(data.weaponMeta).toEqual([
			{ weaponId: 41, pickRate: 0.4, winRate: 0.6 },
			{ weaponId: 40, pickRate: 0.2, winRate: 0.5 },
		]);
	});

	test("prefers the confirmed tier over the tentative tier", async () => {
		mocks.tentativeTier = 1;
		await seedSlices("4v4", "GOLD", [
			{ weaponId: 40, pickRate: 0.4, winRate: 0.5 },
		]);
		await seedSlices("4v4", "LEVIATHAN", [
			{ weaponId: 41, pickRate: 0.4, winRate: 0.5 },
		]);
		const organization = await TournamentOrganizationFactory.create({
			ownerId: users.id(1),
		});
		const tournament = await TournamentFactory.create(
			{
				authorId: users.id(1),
				organizationId: organization.id,
				minMembersPerTeam: 4,
				startTimes: [SNAPSHOT_AT],
			},
			{ tier: 4 },
		);

		const data = await infoLoader({ params: { id: String(tournament.id) } });

		expect(data.weaponMeta.map((weapon) => weapon.weaponId)).toEqual([40]);
	});

	test("uses the tentative tier of an unstarted untiered tournament", async () => {
		mocks.tentativeTier = 2;
		await seedSlices("4v4", "DIAMOND", [
			{ weaponId: 41, pickRate: 0.4, winRate: 0.5 },
		]);
		await seedSlices("4v4", "ALL", [
			{ weaponId: 40, pickRate: 0.4, winRate: 0.5 },
		]);
		const organization = await TournamentOrganizationFactory.create({
			ownerId: users.id(1),
		});
		const tournament = await TournamentFactory.create({
			authorId: users.id(1),
			organizationId: organization.id,
			minMembersPerTeam: 4,
			startTimes: [SNAPSHOT_AT],
		});

		const data = await infoLoader({ params: { id: String(tournament.id) } });

		expect(data.weaponMeta.map((weapon) => weapon.weaponId)).toEqual([41]);
	});

	test("falls back to the ALL skill bucket and keeps the top five weapons", async () => {
		await seedSlices("4v4", "ALL", [
			{ weaponId: 40, pickRate: 0.6, winRate: 0.5 },
			{ weaponId: 41, pickRate: 0.5, winRate: 0.5 },
			{ weaponId: 200, pickRate: 0.4, winRate: 0.5 },
			{ weaponId: 201, pickRate: 0.3, winRate: 0.5 },
			{ weaponId: 205, pickRate: 0.2, winRate: 0.5 },
			{ weaponId: 210, pickRate: 0.1, winRate: 0.5 },
		]);
		const tournament = await TournamentFactory.create({
			authorId: users.id(1),
			minMembersPerTeam: 4,
			startTimes: [SNAPSHOT_AT],
		});

		const data = await infoLoader({ params: { id: String(tournament.id) } });

		expect(data.weaponMeta.map((weapon) => weapon.weaponId)).toEqual([
			40, 41, 200, 201, 205,
		]);
	});

	test("omits the card data for 1v1 tournaments", async () => {
		await seedSlices("4v4", "GOLD", [
			{ weaponId: 40, pickRate: 0.4, winRate: 0.5 },
		]);
		const tournament = await TournamentFactory.create(
			{
				authorId: users.id(1),
				minMembersPerTeam: 1,
				startTimes: [SNAPSHOT_AT],
			},
			{ tier: 4 },
		);

		const data = await infoLoader({ params: { id: String(tournament.id) } });

		expect(data.weaponMeta).toEqual([]);
	});

	test("returns no card data without reliable slices", async () => {
		const tournament = await TournamentFactory.create({
			authorId: users.id(1),
			minMembersPerTeam: 4,
			startTimes: [SNAPSHOT_AT],
		});

		const data = await infoLoader({ params: { id: String(tournament.id) } });

		expect(data.weaponMeta).toEqual([]);
	});
});

async function seedSlices(
	format: "4v4" | "3v3" | "2v2",
	skill: "ALL" | "GOLD" | "DIAMOND" | "LEVIATHAN",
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
