import { beforeEach, describe, expect, test } from "vitest";
import * as BuildFactory from "~/db/seed/factories/BuildFactory";
import * as UserFactory from "~/db/seed/factories/UserFactory";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import type { BuildAbilitiesTuple } from "~/modules/in-game-lists/types";
import { wrappedLoader } from "~/utils/Test";
import { loader } from "./weapon-meta.$weaponId.server";

const SNAPSHOT_AT = 1_700_086_400;
const ABILITIES: BuildAbilitiesTuple = [
	["ISM", "ISM", "ISM", "ISM"],
	["SSU", "SSU", "SSU", "SSU"],
	["RSU", "RSU", "RSU", "RSU"],
];

const users = UserFactory.pool();
const weaponMetaDetailLoader = wrappedLoader<
	Awaited<ReturnType<typeof loader>>
>({ loader });

describe("weapon meta detail loader", () => {
	beforeEach(async () => {
		await users.create(2);
	});

	test.each(["99999", "not-a-weapon"])(
		"returns 404 for weapon id %s",
		async (weaponId) => {
			await expect(
				weaponMetaDetailLoader({ params: { weaponId } }),
			).rejects.toThrow("Response thrown with status code: 404");
		},
	);

	test("returns empty data for a valid weapon without snapshot rows", async () => {
		const data = await weaponMetaDetailLoader({ params: { weaponId: "40" } });

		expect(data).toMatchObject({
			weaponId: 40,
			slug: "splattershot",
			slices: [],
			trends: [],
		});
		expect(data.popular.builds).toEqual([]);
	});

	test("marks low-sample slices without dropping them", async () => {
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "ALL",
			sampleSize: 10,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "GOLD",
			sampleSize: 40,
		});
		await WeaponMetaStatsFactory.create({
			snapshotAt: SNAPSHOT_AT,
			weaponId: 40,
			mode: "SZ",
			timeframe: "week",
			format: "4v4",
			skill: "ALL",
			sampleSize: 50,
		});

		const data = await weaponMetaDetailLoader({ params: { weaponId: "40" } });

		expect(data.slices).toHaveLength(2);
		expect(data.slices.find((slice) => slice.skill === "ALL")).toMatchObject({
			sampleSize: 10,
			belowThreshold: true,
		});
		expect(data.slices.find((slice) => slice.skill === "GOLD")).toMatchObject({
			sampleSize: 40,
			belowThreshold: false,
		});
	});

	test("returns popular builds and their abilities", async () => {
		for (const index of [1, 2]) {
			await BuildFactory.create({
				ownerId: users.id(index),
				weaponSplIds: [40],
				abilities: ABILITIES,
			});
		}

		const data = await weaponMetaDetailLoader({ params: { weaponId: "40" } });

		expect(data.popular.playersCount).toBe(2);
		expect(data.popular.builds).toHaveLength(1);
		expect(data.popular.builds[0]).toMatchObject({
			rank: 1,
			playersCount: 2,
		});
		expect(data.popular.builds[0]?.abilities.flat()).toContain("ISM");
	});
});
