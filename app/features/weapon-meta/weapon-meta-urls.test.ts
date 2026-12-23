import { describe, expect, test } from "vitest";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import {
	WEAPON_META_PAGE,
	weaponMetaPage,
	weaponMetaWeaponPage,
} from "./weapon-meta-urls";

describe("weapon meta URLs", () => {
	test("builds the overview URL", () => {
		expect(weaponMetaPage()).toBe(WEAPON_META_PAGE);
		expect(WEAPON_META_PAGE).toBe("/weapon-meta");
	});

	test.each<[MainWeaponId, string]>([
		[40, "/weapon-meta/40"],
		[41, "/weapon-meta/41"],
		[200, "/weapon-meta/200"],
	])("builds the detail URL of weapon %i", (weaponId, expected) => {
		expect(weaponMetaWeaponPage(weaponId)).toBe(expected);
	});
});
