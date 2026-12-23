import { MAX_TREND_SERIES } from "../weapon-meta-constants";

/**
 * Helpers that shape weapon meta trend data for charts: points ordered oldest to newest,
 * at most `MAX_TREND_SERIES` series, and detection of a single-point series.
 */

/** Copy of the points ordered ascending by snapshot day. */
export function normalizeTrendPoints<TPoint extends { snapshotAt: number }>(
	points: readonly TPoint[],
): TPoint[] {
	return [...points].sort((a, b) => a.snapshotAt - b.snapshotAt);
}

/** Keeps at most `MAX_TREND_SERIES` series, preserving their order. */
export function capTrendSeries<TSeries>(series: readonly TSeries[]): TSeries[] {
	return series.slice(0, MAX_TREND_SERIES);
}

/**
 * Whether a series has exactly one point and therefore needs a visible dot instead of a line.
 * @internal
 */
export function isSinglePointSeries(points: readonly unknown[]): boolean {
	return points.length === 1;
}
