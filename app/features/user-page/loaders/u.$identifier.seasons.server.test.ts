import { beforeEach, describe, expect, test } from "vitest";
import * as SQMatchFactory from "~/db/seed/factories/SQMatchFactory";
import * as SQReportedWeaponFactory from "~/db/seed/factories/SQReportedWeaponFactory";
import * as UserFactory from "~/db/seed/factories/UserFactory";
import * as WeaponMetaStatsFactory from "~/db/seed/factories/WeaponMetaStatsFactory";
import { FULL_GROUP_SIZE } from "~/features/sendouq/q-constants";
import { wrappedLoader } from "~/utils/Test";
import { userPageAsyncLocalStorage } from "../user-page-context.server";
import { loader } from "./u.$identifier.seasons.server";

const SNAPSHOT_AT = 1_700_086_400;
const users = UserFactory.pool();
const targetUserId = () => users.id(1);
const seasonsLoader = wrappedLoader<Awaited<ReturnType<typeof loader>>>({
	loader,
});

function loadSeasons() {
	return userPageAsyncLocalStorage.run(
		{
			user: { id: targetUserId(), customUrl: null, isPlaceholder: 0 },
		},
		() =>
			seasonsLoader({
				user: targetUserId(),
			}),
	);
}

async function concludedMatchWithReports(
	reports: Array<{ mapIndex: number; weaponSplId: 40 | 41 }>,
) {
	const match = await SQMatchFactory.create(
		{
			alphaUserIds: users.ids(FULL_GROUP_SIZE),
			bravoUserIds: users.ids(FULL_GROUP_SIZE * 2).slice(FULL_GROUP_SIZE),
		},
		{ isConcluded: true },
	);
	if (reports.length > 0) {
		await SQReportedWeaponFactory.createMany(reports.length, (index) => ({
			groupMatchId: match.id,
			mapIndex: reports[index]!.mapIndex,
			userId: targetUserId(),
			weaponSplId: reports[index]!.weaponSplId,
		}));
	}

	return match;
}

async function seedMeta() {
	await WeaponMetaStatsFactory.create({
		snapshotAt: SNAPSHOT_AT,
		weaponId: 40,
		mode: "ALL",
		timeframe: "season",
		format: "4v4",
		skill: "ALL",
		pickRate: 0.4,
		winRate: 0.55,
		sampleSize: 40,
	});
	await WeaponMetaStatsFactory.create({
		snapshotAt: SNAPSHOT_AT,
		weaponId: 41,
		mode: "ALL",
		timeframe: "season",
		format: "4v4",
		skill: "ALL",
		pickRate: 0.2,
		winRate: 0.45,
		sampleSize: 40,
	});
}

describe("user seasons loader weapon meta match", () => {
	beforeEach(async () => {
		await users.create(FULL_GROUP_SIZE * 2);
	});

	test("computes the weighted match percentage and weapon breakdown", async () => {
		await concludedMatchWithReports([
			{ mapIndex: 0, weaponSplId: 40 },
			{ mapIndex: 1, weaponSplId: 40 },
			{ mapIndex: 2, weaponSplId: 40 },
			{ mapIndex: 3, weaponSplId: 41 },
		]);
		await seedMeta();

		const data = await loadSeasons();

		expect(data?.weaponMetaMatch).toEqual({
			percentage: 88,
			weapons: [
				{ weaponId: 40, usageShare: 0.75, pickRate: 0.4, winRate: 0.55 },
				{ weaponId: 41, usageShare: 0.25, pickRate: 0.2, winRate: 0.45 },
			],
		});
	});

	test("hides the match without reported weapons", async () => {
		await concludedMatchWithReports([]);
		await seedMeta();

		const data = await loadSeasons();

		expect(data?.weaponMetaMatch).toBeNull();
	});

	test("hides the match without meta rows", async () => {
		await concludedMatchWithReports([{ mapIndex: 0, weaponSplId: 40 }]);

		const data = await loadSeasons();

		expect(data?.weaponMetaMatch).toBeNull();
	});
});
