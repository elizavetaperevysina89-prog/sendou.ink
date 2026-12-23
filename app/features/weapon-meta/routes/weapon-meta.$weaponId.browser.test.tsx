import { createBrowserRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import type { BuildAbilitiesTuple } from "~/modules/in-game-lists/types";
import { weaponMetaDetailSearchParams } from "../weapon-meta-search-params";
import WeaponMetaWeaponPage from "./weapon-meta.$weaponId";

vi.mock("../loaders/weapon-meta.$weaponId.server", () => ({ loader: vi.fn() }));

const SNAPSHOT_AT = 1_700_086_400;
const ABILITIES: BuildAbilitiesTuple = [
	["ISM", "ISM", "ISM", "ISM"],
	["SSU", "SSU", "SSU", "SSU"],
	["RSU", "RSU", "RSU", "RSU"],
];

const slice = ({
	mode = "SZ" as const,
	skill = "ALL" as const,
	sampleSize = 40,
	pickRate = 0.5,
}: {
	mode?: "SZ" | "TC" | "ALL";
	skill?: "ALL" | "GOLD";
	sampleSize?: number;
	pickRate?: number;
}) => ({
	weaponId: 40 as const,
	mode,
	timeframe: "season" as const,
	format: "4v4" as const,
	skill,
	pickRate,
	winRate: 0.55,
	averagePlacement: null,
	sampleSize,
	tierDistribution: { GOLD: sampleSize },
	buildCount: 2,
	belowThreshold: sampleSize < 30,
});

const popularBuild = {
	id: "ISM_10",
	rank: 1,
	playersCount: 2,
	playersPercentage: 100,
	abilities: ABILITIES,
	modes: ["SZ" as const],
	abilityPoints: [{ ability: "ISM" as const, abilityPoints: 10 }],
};

const detailData = {
	weaponId: 40 as const,
	slug: "splattershot",
	slices: [
		slice({ mode: "SZ", skill: "ALL", sampleSize: 40, pickRate: 0.5 }),
		slice({ mode: "TC", skill: "ALL", sampleSize: 40, pickRate: 0.25 }),
		slice({ mode: "SZ", skill: "GOLD", sampleSize: 10, pickRate: 0.75 }),
	],
	trends: [
		{
			snapshotAt: SNAPSHOT_AT,
			pickRate: 0.5,
			winRate: 0.55,
			averagePlacement: null,
			sampleSize: 40,
		},
	],
	popular: {
		builds: [popularBuild],
		staples: [{ ability: "ISM" as const, buildsCount: 1 }],
		playersCount: 2,
		uniqueBuildsCount: 1,
		topBuildsCount: 1,
		topBuildsPercentage: 100,
	},
};

const weekData = {
	...detailData,
	slices: [slice({ mode: "SZ", skill: "ALL", sampleSize: 50, pickRate: 0.8 })],
};

const emptyData = {
	...detailData,
	slices: [],
	trends: [],
	popular: {
		builds: [],
		staples: [],
		playersCount: 0,
		uniqueBuildsCount: 0,
		topBuildsCount: 0,
		topBuildsPercentage: 0,
	},
};

function renderPage(
	loader: (args: { request: Request }) => unknown,
	initialUrl = "/weapon-meta/40",
) {
	window.history.replaceState(null, "", initialUrl);
	const container = document.body.appendChild(document.createElement("div"));
	container.style.width = "100%";

	const router = createBrowserRouter([
		{
			path: "*",
			element: <WeaponMetaWeaponPage />,
			loader: loader as never,
		},
	]);

	return render(<RouterProvider router={router} />, { container });
}

const currentSearchParams = () => new URLSearchParams(window.location.search);
const rowTexts = (container: HTMLElement) =>
	[...container.querySelectorAll('[data-testid="weapon-meta-slice-row"]')].map(
		(row) => row.textContent ?? "",
	);

afterEach(() => {
	window.history.replaceState(null, "", window.location.pathname);
});

describe("WeaponMetaWeaponPage", () => {
	test("shows stats tables by mode and skill and marks low-sample slices", async () => {
		const screen = await renderPage(() => detailData);

		await expect
			.element(screen.getByRole("heading", { name: "Splattershot" }))
			.toBeVisible();
		await expect.element(screen.getByText("Stats by mode")).toBeVisible();
		await expect
			.element(screen.getByText("Stats by skill level"))
			.toBeVisible();
		const rows = rowTexts(screen.container);
		expect(rows.some((row) => row.includes("TC") && row.includes("25%"))).toBe(
			true,
		);
		expect(rows.some((row) => row.includes("Gold"))).toBe(true);
		await expect
			.element(screen.getByTestId("low-sample-marker"))
			.toHaveTextContent("Low sample");
	});

	test("changing the timeframe updates the URL and the rows", async () => {
		const screen = await renderPage(({ request }) => {
			const { timeframe } = weaponMetaDetailSearchParams.parse(
				new URL(request.url),
			);

			return timeframe === "week" ? weekData : detailData;
		});

		await screen.getByRole("button", { name: /Timeframe/ }).click();
		await screen.getByRole("option", { name: "Week" }).click();

		await expect
			.poll(() => currentSearchParams().get("timeframe"))
			.toBe("week");
		await expect
			.poll(() => rowTexts(screen.container).some((row) => row.includes("80%")))
			.toBe(true);
	});

	test("links a popular build to the analyzer", async () => {
		const screen = await renderPage(() => detailData);

		const analyzerLink = screen.getByRole("link", { name: "Analyzer" });
		await expect.element(analyzerLink).toBeVisible();
		expect(analyzerLink.element().getAttribute("href")).toContain(
			"/analyzer?weapon=40",
		);
	});

	test("shows no-data states and a link to the weapon builds", async () => {
		const screen = await renderPage(() => emptyData);

		await expect
			.element(
				screen.getByText("No stats for this weapon in the selected slice yet."),
			)
			.toBeVisible();
		expect(screen.getByText("No trend data").all()).toHaveLength(2);
		await expect
			.element(screen.getByText("No popular builds for this weapon yet"))
			.toBeVisible();
		const buildsLink = screen.getByRole("link", { name: "View builds" });
		expect(buildsLink.element().getAttribute("href")).toBe(
			"/builds/splattershot",
		);
	});
});
