import { describe, test } from "vitest";
import { rankedModesShort } from "~/modules/in-game-lists/modes";
import {
	assertDecodesToDefault,
	assertRoundTrips,
} from "~/modules/search-params/search-params-test-utils";
import {
	WEAPON_META_FORMATS,
	WEAPON_META_SKILLS,
	WEAPON_META_TIMEFRAMES,
} from "./weapon-meta-constants";
import {
	weaponMetaDetailSearchParams,
	weaponMetaSearchParams,
} from "./weapon-meta-search-params";

describe("weaponMetaSearchParams", () => {
	test("round-trips", () => {
		assertRoundTrips(weaponMetaSearchParams, {
			mode: [...rankedModesShort],
			timeframe: [...WEAPON_META_TIMEFRAMES],
			format: [...WEAPON_META_FORMATS],
			skill: [...WEAPON_META_SKILLS],
			sort: ["pickRate", "winRate", "name"],
			order: ["asc", "desc"],
		});
	});

	test("decodes garbage to defaults", () => {
		assertDecodesToDefault(weaponMetaSearchParams, "mode", [["TW"], ["bogus"]]);
		assertDecodesToDefault(weaponMetaSearchParams, "timeframe", [
			["year"],
			[""],
		]);
		assertDecodesToDefault(weaponMetaSearchParams, "format", [["5v5"]]);
		assertDecodesToDefault(weaponMetaSearchParams, "skill", [
			["MASTER"],
			["leviathan"],
		]);
		assertDecodesToDefault(weaponMetaSearchParams, "sort", [["popularity"]]);
		assertDecodesToDefault(weaponMetaSearchParams, "order", [["up"], [""]]);
	});
});

describe("weaponMetaDetailSearchParams", () => {
	test("round-trips", () => {
		assertRoundTrips(weaponMetaDetailSearchParams, {
			mode: [...rankedModesShort],
			timeframe: [...WEAPON_META_TIMEFRAMES],
			format: [...WEAPON_META_FORMATS],
			skill: [...WEAPON_META_SKILLS],
		});
	});

	test("decodes garbage to defaults", () => {
		assertDecodesToDefault(weaponMetaDetailSearchParams, "mode", [["TW"]]);
		assertDecodesToDefault(weaponMetaDetailSearchParams, "timeframe", [
			["year"],
		]);
		assertDecodesToDefault(weaponMetaDetailSearchParams, "format", [["5v5"]]);
		assertDecodesToDefault(weaponMetaDetailSearchParams, "skill", [["MASTER"]]);
	});
});
