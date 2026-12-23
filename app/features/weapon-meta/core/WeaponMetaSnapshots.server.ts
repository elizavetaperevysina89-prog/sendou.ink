import * as BuildRepository from "~/features/builds/BuildRepository.server";
import * as WeaponMetaRepository from "../WeaponMetaRepository.server";
import {
	SNAPSHOT_RETENTION_DAYS,
	WEAPON_META_TIMEFRAMES,
} from "../weapon-meta-constants";
import type { WeaponMetaSnapshotRow } from "../weapon-meta-types";
import { snapshotDayStart, timeframeWindow } from "./TrendWindows";
import { buildSnapshotRows } from "./WeaponMeta";
import { clearWeaponMetaCache } from "./WeaponMetaCache.server";

const SECONDS_PER_DAY = 86_400;

/** Computes and persists the day's weapon meta snapshots for every timeframe, then prunes old history. */
export async function computeWeaponMetaSnapshots({ now }: { now: Date }) {
	const snapshotAt = snapshotDayStart(now);
	const buildCounts = await BuildRepository.countAllPublicByWeaponId();
	const rows: WeaponMetaSnapshotRow[] = [];

	for (const timeframe of WEAPON_META_TIMEFRAMES) {
		const window = timeframeWindow(timeframe, snapshotAt);
		if (!window) continue;

		const sendouq = await WeaponMetaRepository.aggregateSendouQPicks(window);
		const tournaments =
			await WeaponMetaRepository.aggregateTournamentPicks(window);

		rows.push(
			...buildSnapshotRows({
				timeframe,
				sendouq,
				tournaments,
				buildCounts,
			}),
		);
	}

	await WeaponMetaRepository.replaceSnapshot({ snapshotAt, rows });
	await WeaponMetaRepository.deleteSnapshotsBefore(
		snapshotAt - SNAPSHOT_RETENTION_DAYS * SECONDS_PER_DAY,
	);
	clearWeaponMetaCache();
}
