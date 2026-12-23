import { NZAP_TEST_ID } from "~/db/seed/constants";
import { ADMIN_ID } from "~/features/admin/admin-constants";
import type {
	BuildAbilitiesTuple,
	MainWeaponId,
} from "~/modules/in-game-lists/types";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import type { Factories } from "./helpers/factories";
import { expect, test } from "./helpers/playwright";
import { WeaponMetaPage } from "./pages/weapon-meta/weapon-meta-page";
import { WeaponMetaWeaponPage } from "./pages/weapon-meta/weapon-meta-weapon-page";

const SPLATTERSHOT: MainWeaponId = 40;
const LUNA_BLASTER: MainWeaponId = 200;
const CARBON_ROLLER: MainWeaponId = 1000;

const ABILITIES: BuildAbilitiesTuple = [
	["ISM", "ISM", "ISM", "ISM"],
	["SSU", "SSU", "SSU", "SSU"],
	["RSU", "RSU", "RSU", "RSU"],
];

async function seedWeaponMetaStats(
	factories: Factories,
	rows: Array<{
		weaponId: MainWeaponId;
		pickRate: number;
		winRate: number;
		mode?: "SZ" | "TC";
	}>,
) {
	const snapshotAt = dateToDatabaseTimestamp(new Date());
	for (const row of rows) {
		await factories.WeaponMetaStatsFactory.create({
			snapshotAt,
			weaponId: row.weaponId,
			mode: row.mode ?? "SZ",
			timeframe: "season",
			format: "4v4",
			skill: "ALL",
			pickRate: row.pickRate,
			winRate: row.winRate,
			sampleSize: 40,
		});
	}
}

test.describe("Weapon meta", () => {
	test("browses the overview, sorts and filters it", async ({
		page,
		factories,
	}) => {
		await seedWeaponMetaStats(factories, [
			{ weaponId: SPLATTERSHOT, pickRate: 0.3, winRate: 0.5 },
			{ weaponId: LUNA_BLASTER, pickRate: 0.1, winRate: 0.4 },
			{ weaponId: CARBON_ROLLER, pickRate: 0.2, winRate: 0.45, mode: "TC" },
		]);

		const weaponMeta = new WeaponMetaPage(page);
		await weaponMeta.goto();

		await expect(weaponMeta.weaponRow(SPLATTERSHOT)).toBeVisible();
		await weaponMeta.sortBy("Weapon");
		await expect(page).toHaveURL(/sort=name/);
		await expect(weaponMeta.locators.rows.first()).toContainText(
			"Luna Blaster",
		);

		await weaponMeta.filterMode("TC");
		await expect(page).toHaveURL(/mode=TC/);
		await expect(weaponMeta.weaponRow(CARBON_ROLLER)).toBeVisible();
		await expect(weaponMeta.weaponRow(SPLATTERSHOT)).toHaveCount(0);
	});

	test("links from the overview to a weapon's detail page", async ({
		page,
		factories,
	}) => {
		await seedWeaponMetaStats(factories, [
			{ weaponId: SPLATTERSHOT, pickRate: 0.3, winRate: 0.5 },
		]);

		const weaponMeta = new WeaponMetaPage(page);
		await weaponMeta.goto();
		await weaponMeta.weaponLink(SPLATTERSHOT).click();

		await expect(page).toHaveURL(/\/weapon-meta\/40$/);
	});

	test("shows a weapon's stats and popular builds", async ({
		page,
		factories,
	}) => {
		await seedWeaponMetaStats(factories, [
			{ weaponId: SPLATTERSHOT, pickRate: 0.3, winRate: 0.5 },
		]);
		for (const ownerId of [ADMIN_ID, NZAP_TEST_ID]) {
			await factories.BuildFactory.create({
				ownerId,
				weaponSplIds: [SPLATTERSHOT],
				abilities: ABILITIES,
			});
		}

		const detail = new WeaponMetaWeaponPage(page);
		await detail.goto(SPLATTERSHOT);

		await expect(detail.heading("Splattershot")).toBeVisible();
		await expect(detail.locators.sliceRows.first()).toBeVisible();
		await expect(detail.locators.analyzerLink).toBeVisible();
		await expect(detail.locators.analyzerLink).toHaveAttribute(
			"href",
			/\/analyzer\?.*weapon=40/,
		);
	});
});
