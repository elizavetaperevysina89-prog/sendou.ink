import { describe, expect, test } from "vitest";
import * as Seasons from "~/features/mmr/core/Seasons";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import * as TrendWindows from "./TrendWindows";

const DAY = 86_400;
const SNAPSHOT_AT = Date.UTC(2026, 4, 1) / 1000;
const OFF_SEASON_DAY = new Date("2023-08-29T12:00:00Z");
const BEFORE_SEASONS = new Date("2023-01-01T12:00:00Z");

describe("TrendWindows.snapshotDayStart", () => {
	test("returns the UTC day start of the given date", () => {
		expect(
			TrendWindows.snapshotDayStart(new Date("2026-05-01T15:30:45Z")),
		).toBe(SNAPSHOT_AT);
	});
});

describe("TrendWindows.timeframeWindow", () => {
	test("week covers the 7 UTC days ending with the snapshot day, end exclusive", () => {
		expect(TrendWindows.timeframeWindow("week", SNAPSHOT_AT)).toEqual({
			startsAt: SNAPSHOT_AT - 6 * DAY,
			endsAt: SNAPSHOT_AT + DAY,
			endsInclusive: false,
		});
	});

	test("month covers the 30 UTC days ending with the snapshot day, end exclusive", () => {
		expect(TrendWindows.timeframeWindow("month", SNAPSHOT_AT)).toEqual({
			startsAt: SNAPSHOT_AT - 29 * DAY,
			endsAt: SNAPSHOT_AT + DAY,
			endsInclusive: false,
		});
	});

	test("season covers the reporting range of the current season inclusively", () => {
		const current = Seasons.current(new Date(SNAPSHOT_AT * 1000));
		expect(current).not.toBeNull();
		const { starts, ends } = Seasons.nthToReportingDateRange(current!.nth);

		expect(TrendWindows.timeframeWindow("season", SNAPSHOT_AT)).toEqual({
			startsAt: dateToDatabaseTimestamp(starts),
			endsAt: dateToDatabaseTimestamp(ends),
			endsInclusive: true,
		});
	});

	test("off-season uses the latest started season", () => {
		const snapshotAt = TrendWindows.snapshotDayStart(OFF_SEASON_DAY);
		expect(Seasons.current(new Date(snapshotAt * 1000))).toBeNull();
		const { starts, ends } = Seasons.nthToReportingDateRange(0);

		expect(TrendWindows.timeframeWindow("season", snapshotAt)).toEqual({
			startsAt: dateToDatabaseTimestamp(starts),
			endsAt: dateToDatabaseTimestamp(ends),
			endsInclusive: true,
		});
	});

	test("no started season yields no window", () => {
		const snapshotAt = TrendWindows.snapshotDayStart(BEFORE_SEASONS);

		expect(TrendWindows.timeframeWindow("season", snapshotAt)).toBeNull();
	});
});

describe("TrendWindows.trendWindow", () => {
	test.each([
		{
			why: "week",
			timeframe: "week" as const,
			expected: {
				startsAt: SNAPSHOT_AT - 6 * DAY,
				endsAt: SNAPSHOT_AT,
				endsInclusive: true,
			},
		},
		{
			why: "month",
			timeframe: "month" as const,
			expected: {
				startsAt: SNAPSHOT_AT - 29 * DAY,
				endsAt: SNAPSHOT_AT,
				endsInclusive: true,
			},
		},
	])(
		"$why ends on the latest snapshot day inclusively",
		({ timeframe, expected }) => {
			expect(TrendWindows.trendWindow(timeframe, SNAPSHOT_AT)).toEqual(
				expected,
			);
		},
	);

	test("season uses the reporting range of the season current at the latest snapshot", () => {
		const current = Seasons.current(new Date(SNAPSHOT_AT * 1000))!;
		const { starts, ends } = Seasons.nthToReportingDateRange(current.nth);

		expect(TrendWindows.trendWindow("season", SNAPSHOT_AT)).toEqual({
			startsAt: dateToDatabaseTimestamp(starts),
			endsAt: dateToDatabaseTimestamp(ends),
			endsInclusive: true,
		});
	});

	test("season falls back to the latest started season off-season", () => {
		const latestSnapshotAt = TrendWindows.snapshotDayStart(OFF_SEASON_DAY);
		const { starts, ends } = Seasons.nthToReportingDateRange(0);

		expect(TrendWindows.trendWindow("season", latestSnapshotAt)).toEqual({
			startsAt: dateToDatabaseTimestamp(starts),
			endsAt: dateToDatabaseTimestamp(ends),
			endsInclusive: true,
		});
	});

	test("season yields no window before any season started", () => {
		expect(
			TrendWindows.trendWindow(
				"season",
				TrendWindows.snapshotDayStart(BEFORE_SEASONS),
			),
		).toBeNull();
	});
});
