import cachified from "@epic-web/cachified";
import { hoursToMilliseconds } from "date-fns";
import type { MainWeaponId } from "~/modules/in-game-lists/types";
import { cache, ttl } from "~/utils/cache.server";
import * as WeaponMetaRepository from "../WeaponMetaRepository.server";
import type {
	WeaponMetaFormat,
	WeaponMetaMode,
	WeaponMetaOverviewSort,
	WeaponMetaSkill,
	WeaponMetaSnapshotRow,
	WeaponMetaStat,
	WeaponMetaTimeframe,
	WeaponMetaTrendPoint,
} from "../weapon-meta-types";
import { trendWindow } from "./TrendWindows";
import { isBelowThreshold } from "./WeaponMeta";

/**
 * Cached read layer for weapon meta stats over the shared in-process cache. Every key used is
 * tracked so a snapshot write can invalidate exactly the meta entries without enumerating the LRU.
 */

const CACHE_PREFIX = "weapon-meta:";
const CACHE_TTL_MS = hoursToMilliseconds(12);
const CACHE_STALE_MS = hoursToMilliseconds(24);

const trackedKeys = new Set<string>();

interface SliceFilters {
	mode: WeaponMetaMode;
	timeframe: WeaponMetaTimeframe;
	format: WeaponMetaFormat;
	skill: WeaponMetaSkill;
}

interface OverviewFilters extends SliceFilters {
	sort: WeaponMetaOverviewSort;
}

export interface WeaponMetaDetail {
	snapshotAt: number | null;
	stat: (WeaponMetaStat & { belowThreshold: boolean }) | null;
}

export async function findWeaponMetaOverview(
	filters: OverviewFilters,
): Promise<{ snapshotAt: number | null; weapons: WeaponMetaStat[] }> {
	const key = `overview:${filterKey(filters)}:${filters.sort}`;

	return cachedValue(key, async () => {
		const snapshotAt = await WeaponMetaRepository.findLatestSnapshotAt();
		if (snapshotAt === null) return { snapshotAt: null, weapons: [] };

		const weapons = await WeaponMetaRepository.findOverview({
			...filters,
			snapshotAt,
		});

		return { snapshotAt, weapons };
	});
}

export async function findWeaponMetaDetail(
	weaponId: MainWeaponId,
	filters: SliceFilters,
): Promise<WeaponMetaDetail> {
	const key = `detail:${weaponId}:${filterKey(filters)}`;

	return cachedValue(key, async () => {
		const snapshotAt = await WeaponMetaRepository.findLatestSnapshotAt();
		if (snapshotAt === null) return { snapshotAt: null, stat: null };

		const row = await WeaponMetaRepository.findWeaponStat({
			weaponId,
			...filters,
			snapshotAt,
		});
		if (!row) return { snapshotAt, stat: null };

		return {
			snapshotAt,
			stat: { ...row, belowThreshold: isBelowThreshold(row.sampleSize) },
		};
	});
}

export async function findWeaponMetaTrends(
	weaponId: MainWeaponId,
	filters: SliceFilters,
): Promise<WeaponMetaTrendPoint[]> {
	const key = `trends:${weaponId}:${filterKey(filters)}`;

	return cachedValue(key, async () => {
		const snapshotAt = await WeaponMetaRepository.findLatestSnapshotAt();
		if (snapshotAt === null) return [];

		const window = trendWindow(filters.timeframe, snapshotAt);
		if (!window) return [];

		return WeaponMetaRepository.findTrends({
			weaponId,
			...filters,
			window,
		});
	});
}

export async function findWeaponMetaComparison(
	weaponIds: readonly MainWeaponId[],
	filters: SliceFilters,
): Promise<{
	snapshotAt: number | null;
	weapons: Array<{
		weaponId: MainWeaponId;
		stat: (WeaponMetaStat & { belowThreshold: boolean }) | null;
		trend: WeaponMetaTrendPoint[];
	}>;
}> {
	const key = `comparison:${weaponIds.join(",")}:${filterKey(filters)}`;

	return cachedValue(key, async () => {
		const snapshotAt = await WeaponMetaRepository.findLatestSnapshotAt();
		if (snapshotAt === null) {
			return {
				snapshotAt: null,
				weapons: weaponIds.map((weaponId) => ({
					weaponId,
					stat: null,
					trend: [],
				})),
			};
		}

		const window = trendWindow(filters.timeframe, snapshotAt);
		const weapons: Array<{
			weaponId: MainWeaponId;
			stat: (WeaponMetaStat & { belowThreshold: boolean }) | null;
			trend: WeaponMetaTrendPoint[];
		}> = [];

		for (const weaponId of weaponIds) {
			const row = await WeaponMetaRepository.findWeaponStat({
				weaponId,
				...filters,
				snapshotAt,
			});
			const trend = window
				? await WeaponMetaRepository.findTrends({
						weaponId,
						...filters,
						window,
					})
				: [];

			weapons.push({
				weaponId,
				stat: row
					? { ...row, belowThreshold: isBelowThreshold(row.sampleSize) }
					: null,
				trend,
			});
		}

		return { snapshotAt, weapons };
	});
}

export async function findFormatMetaSlices(): Promise<WeaponMetaSnapshotRow[]> {
	return cachedValue("format-slices", async () =>
		WeaponMetaRepository.findFormatSlices({ timeframe: "season" }),
	);
}

export function clearWeaponMetaCache() {
	for (const key of trackedKeys) {
		cache.delete(key);
	}
	trackedKeys.clear();
}

function filterKey(filters: SliceFilters) {
	return `${filters.mode}:${filters.timeframe}:${filters.format}:${filters.skill}`;
}

function cachedValue<T>(key: string, getFreshValue: () => Promise<T>) {
	const fullKey = `${CACHE_PREFIX}${key}`;
	trackedKeys.add(fullKey);

	return cachified({
		key: fullKey,
		cache,
		ttl: ttl(CACHE_TTL_MS),
		staleWhileRevalidate: ttl(CACHE_STALE_MS),
		getFreshValue,
	});
}
