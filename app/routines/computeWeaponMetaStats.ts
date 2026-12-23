import { computeWeaponMetaSnapshots } from "../features/weapon-meta/core/WeaponMetaSnapshots.server";
import { Routine } from "./routine.server";

export const ComputeWeaponMetaStatsRoutine = new Routine({
	name: "ComputeWeaponMetaStats",
	func: async () => {
		await computeWeaponMetaSnapshots({ now: new Date() });
	},
});
