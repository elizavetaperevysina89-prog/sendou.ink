import { describe, expect, test } from "vitest";
import type { TournamentTierNumber } from "~/features/tournament/core/tiering";
import * as SkillBuckets from "./SkillBuckets";

describe("SkillBuckets.tournamentTierToSkillBucket", () => {
	test.each([
		{ tier: 1, expected: "LEVIATHAN" },
		{ tier: 2, expected: "DIAMOND" },
		{ tier: 3, expected: "PLATINUM" },
		{ tier: 4, expected: "GOLD" },
		{ tier: 5, expected: "GOLD" },
		{ tier: 6, expected: "SILVER" },
		{ tier: 7, expected: "BRONZE" },
		{ tier: 8, expected: "IRON" },
		{ tier: 9, expected: "IRON" },
		{ tier: null, expected: null },
	] as Array<{
		tier: TournamentTierNumber | null;
		expected: string | null;
	}>)("tier $tier maps to $expected", ({ tier, expected }) => {
		expect(SkillBuckets.tournamentTierToSkillBucket(tier)).toBe(expected);
	});
});

describe("SkillBuckets.formatFromTeamSize", () => {
	test.each([
		{ size: 2, expected: "2v2" },
		{ size: 3, expected: "3v3" },
		{ size: 4, expected: "4v4" },
		{ size: null, expected: "4v4" },
		{ size: undefined, expected: "4v4" },
		{ size: 1, expected: null },
		{ size: 5, expected: null },
		{ size: 0, expected: null },
	])("team size $size gives $expected", ({ size, expected }) => {
		expect(SkillBuckets.formatFromTeamSize(size)).toBe(expected);
	});
});
