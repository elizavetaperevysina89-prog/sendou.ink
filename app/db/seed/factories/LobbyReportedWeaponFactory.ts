import * as ReportedWeaponRepository from "~/features/sendouq-match/ReportedWeaponRepository.server";
import { actAs } from "../core/actAs";
import { defineFactory } from "../core/defineFactory";
import * as SplatoonFaker from "../core/SplatoonFaker";

type InsertArgs = Parameters<
	typeof ReportedWeaponRepository.upsertOwnLobby
>[0] & {
	userId: number;
};

/** `userId` is whose weapon it was. `mapIndex` identifies the row so it is not defaulted. */
export const { create, createMany } = defineFactory({
	defaults: () => ({
		weaponSplId: SplatoonFaker.mainWeapon(),
	}),
	insert: ({ userId, ...args }: InsertArgs) =>
		actAs(userId, () => ReportedWeaponRepository.upsertOwnLobby(args)),
});
