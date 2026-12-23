import type {
	WeaponMetaFormat,
	WeaponMetaMode,
	WeaponMetaSkill,
	WeaponMetaTimeframe,
} from "~/features/weapon-meta/weapon-meta-types";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import * as WeaponMetaStatsFactory from "../factories/WeaponMetaStatsFactory";

const SECONDS_PER_DAY = 86_400;
const SNAPSHOT_DAYS = 4;
const WEAPONS: MainWeaponId[] = [40, 41, 200, 1000, 2000];
const MODES: WeaponMetaMode[] = ["SZ", "TC", "RM", "CB", "ALL"];
const TIMEFRAMES: WeaponMetaTimeframe[] = ["week", "month", "season"];
const PICK_WEIGHTS = [0.3, 0.25, 0.2, 0.15, 0.1];

export async function seedWeaponMetaStats() {
	const todayStart =
		dateToDatabaseTimestamp(new Date()) -
		(dateToDatabaseTimestamp(new Date()) % SECONDS_PER_DAY);

	for (let day = 0; day < SNAPSHOT_DAYS; day++) {
		const snapshotAt = todayStart - day * SECONDS_PER_DAY;

		for (const timeframe of TIMEFRAMES) {
			for (const mode of MODES) {
				await seedSlice({
					snapshotAt,
					timeframe,
					mode,
					format: "4v4",
					skill: "ALL",
					day,
				});
			}
		}

		for (const format of ["3v3", "2v2"] satisfies WeaponMetaFormat[]) {
			for (const mode of MODES) {
				await seedSlice({
					snapshotAt,
					timeframe: "season",
					mode,
					format,
					skill: "ALL",
					day,
				});
			}
		}

		for (const mode of MODES) {
			await seedSlice({
				snapshotAt,
				timeframe: "season",
				mode,
				format: "4v4",
				skill: "GOLD",
				day,
			});
		}
	}
}

async function seedSlice({
	snapshotAt,
	timeframe,
	mode,
	format,
	skill,
	day,
}: {
	snapshotAt: number;
	timeframe: WeaponMetaTimeframe;
	mode: WeaponMetaMode;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
	day: number;
}) {
	const modeIdx = MODES.indexOf(mode);

	for (const [weaponIdx, weaponId] of WEAPONS.entries()) {
		const sampleSize = 40 + ((weaponIdx * 7 + modeIdx * 3 + day * 5) % 40);
		const tierDistribution =
			skill === "ALL"
				? {
						GOLD: Math.round(sampleSize * 0.5),
						PLATINUM: sampleSize - Math.round(sampleSize * 0.5),
					}
				: { [skill]: sampleSize };

		await WeaponMetaStatsFactory.create({
			snapshotAt,
			weaponId,
			mode,
			timeframe,
			format,
			skill,
			pickRate: PICK_WEIGHTS[weaponIdx],
			winRate: 0.45 + ((weaponIdx + modeIdx + day) % 10) * 0.01,
			averagePlacement: modeIdx % 2 === 0 ? 0.15 + weaponIdx * 0.05 : null,
			sampleSize,
			tierDistribution,
			buildCount: weaponIdx * 3,
		});
	}
}
