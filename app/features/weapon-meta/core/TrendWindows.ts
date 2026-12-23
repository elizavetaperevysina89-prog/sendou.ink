import * as Seasons from "~/features/mmr/core/Seasons";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import type { WeaponMetaTimeframe } from "../weapon-meta-types";

/**
 * Time windows of the weapon meta: the UTC snapshot day, the week/month/season aggregation windows
 * and the windows trend reads cover for each timeframe.
 */

const SECONDS_PER_DAY = 86_400;

/** Aggregation or trend window in database timestamps (unix seconds). */
export interface TimeframeWindow {
	/** First included timestamp. */
	startsAt: number;
	/** Last timestamp, inclusive only when `endsInclusive`. */
	endsAt: number;
	endsInclusive: boolean;
}

/** UTC day start (unix seconds) of the day `date` falls on. */
export function snapshotDayStart(date: Date): number {
	const timestamp = dateToDatabaseTimestamp(date);

	return timestamp - (timestamp % SECONDS_PER_DAY);
}

/**
 * Picks window of a timeframe ending on the snapshot day: the 7 or 30 UTC days including it,
 * or the reporting range of the current (else latest started) season. `null` when no season
 * has started yet.
 */
export function timeframeWindow(
	timeframe: WeaponMetaTimeframe,
	snapshotAt: number,
): TimeframeWindow | null {
	if (timeframe === "week") {
		return {
			startsAt: snapshotAt - 6 * SECONDS_PER_DAY,
			endsAt: snapshotAt + SECONDS_PER_DAY,
			endsInclusive: false,
		};
	}
	if (timeframe === "month") {
		return {
			startsAt: snapshotAt - 29 * SECONDS_PER_DAY,
			endsAt: snapshotAt + SECONDS_PER_DAY,
			endsInclusive: false,
		};
	}

	return seasonWindow(snapshotAt);
}

/**
 * Snapshot days a trend read covers for a timeframe, ending on the latest snapshot day:
 * the last 7 or 30 days, or the reporting range of the season current at the latest snapshot.
 */
export function trendWindow(
	timeframe: WeaponMetaTimeframe,
	latestSnapshotAt: number,
): TimeframeWindow | null {
	if (timeframe === "week") {
		return {
			startsAt: latestSnapshotAt - 6 * SECONDS_PER_DAY,
			endsAt: latestSnapshotAt,
			endsInclusive: true,
		};
	}
	if (timeframe === "month") {
		return {
			startsAt: latestSnapshotAt - 29 * SECONDS_PER_DAY,
			endsAt: latestSnapshotAt,
			endsInclusive: true,
		};
	}

	return seasonWindow(latestSnapshotAt);
}

function seasonWindow(snapshotAt: number): TimeframeWindow | null {
	const snapshotDay = new Date(snapshotAt * 1000);
	const season =
		Seasons.current(snapshotDay) ?? latestStartedSeason(snapshotDay);
	if (!season) return null;

	const { starts, ends } = Seasons.nthToReportingDateRange(season.nth);

	return {
		startsAt: dateToDatabaseTimestamp(starts),
		endsAt: dateToDatabaseTimestamp(ends),
		endsInclusive: true,
	};
}

function latestStartedSeason(date: Date) {
	let latest: Seasons.ListItem | null = null;
	for (const season of Seasons.list) {
		if (date >= season.starts) latest = season;
	}

	return latest;
}
