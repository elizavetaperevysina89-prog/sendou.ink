import * as WeaponMetaRepository from "~/features/weapon-meta/WeaponMetaRepository.server";
import { defineFactory } from "../core/defineFactory";
import * as SplatoonFaker from "../core/SplatoonFaker";

type InsertArgs = Parameters<typeof WeaponMetaRepository.insertRows>[0][number];

export const { create, createMany } = defineFactory({
	defaults: () => ({
		snapshotAt: 0,
		weaponId: SplatoonFaker.mainWeapon(),
		mode: "SZ" as const,
		timeframe: "season" as const,
		format: "4v4" as const,
		skill: "ALL" as const,
		pickRate: 0.25,
		winRate: 0.5,
		averagePlacement: null,
		sampleSize: 40,
		tierDistribution: {},
		buildCount: 0,
	}),
	insert: async (row: InsertArgs) => {
		await WeaponMetaRepository.insertRows([row]);
		return row;
	},
});
