import { describe, expect, test } from "vitest";
import * as TrendSeries from "./TrendSeries";

const point = (snapshotAt: number) => ({
	snapshotAt,
	pickRate: 0.1,
	winRate: 0.5,
	averagePlacement: null,
	sampleSize: 40,
});

describe("TrendSeries.normalizeTrendPoints", () => {
	test.each([
		{ why: "no points", points: [], expected: [] },
		{ why: "one point", points: [point(2)], expected: [2] },
		{
			why: "two or more points in reverse order",
			points: [point(3), point(1), point(2)],
			expected: [1, 2, 3],
		},
	])("orders $why ascending by snapshot day", ({ points, expected }) => {
		expect(
			TrendSeries.normalizeTrendPoints(points).map((p) => p.snapshotAt),
		).toEqual(expected);
	});

	test("returns a copy without mutating the input", () => {
		const points = [point(2), point(1)];
		const normalized = TrendSeries.normalizeTrendPoints(points);

		expect(normalized).not.toBe(points);
		expect(points.map((p) => p.snapshotAt)).toEqual([2, 1]);
	});
});

describe("TrendSeries.capTrendSeries", () => {
	test("keeps at most three series and drops the rest", () => {
		const series = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];

		expect(TrendSeries.capTrendSeries(series)).toEqual([
			{ id: 1 },
			{ id: 2 },
			{ id: 3 },
		]);
	});

	test("leaves two or fewer series unchanged", () => {
		const series = [{ id: 1 }, { id: 2 }];

		expect(TrendSeries.capTrendSeries(series)).toEqual(series);
	});
});

describe("TrendSeries.isSinglePointSeries", () => {
	test.each([
		{ why: "no points", points: [], expected: false },
		{ why: "one point", points: [1], expected: true },
		{ why: "two points", points: [1, 2], expected: false },
		{ why: "three points", points: [1, 2, 3], expected: false },
	])("$why", ({ points, expected }) => {
		expect(TrendSeries.isSinglePointSeries(points)).toBe(expected);
	});
});
