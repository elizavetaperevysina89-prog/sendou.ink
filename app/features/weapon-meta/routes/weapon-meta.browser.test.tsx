import { createBrowserRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { weaponMetaSearchParams } from "../weapon-meta-search-params";
import WeaponMetaPage from "./weapon-meta";

vi.mock("../loaders/weapon-meta.server", () => ({ loader: vi.fn() }));

const SNAPSHOT_AT = 1_700_086_400;

const stat = ({
	weaponId,
	pickRate,
	winRate,
	sampleSize = 40,
}: {
	weaponId: 40 | 200 | 1000;
	pickRate: number;
	winRate: number;
	sampleSize?: number;
}) => ({
	weaponId,
	pickRate,
	winRate,
	averagePlacement: null,
	sampleSize,
	tierDistribution: {},
	buildCount: 2,
});

const trenderData = {
	snapshotAt: SNAPSHOT_AT,
	weapons: [
		stat({ weaponId: 200, pickRate: 0.1, winRate: 0.6 }),
		stat({ weaponId: 40, pickRate: 0.3, winRate: 0.4 }),
	],
	trends: [
		{
			weaponId: 40,
			points: [
				{
					snapshotAt: SNAPSHOT_AT,
					pickRate: 0.3,
					winRate: 0.4,
					averagePlacement: null,
					sampleSize: 40,
				},
			],
		},
	],
};

const tcLoaderData = {
	snapshotAt: SNAPSHOT_AT,
	weapons: [stat({ weaponId: 1000, pickRate: 0.2, winRate: 0.5 })],
	trends: [],
};

const emptyLoaderData = {
	snapshotAt: null,
	weapons: [],
	trends: [],
};

function renderPage(
	loader: (args: { request: Request }) => unknown,
	initialUrl = "/weapon-meta",
) {
	window.history.replaceState(null, "", initialUrl);
	const container = document.body.appendChild(document.createElement("div"));
	container.style.width = "100%";

	const router = createBrowserRouter([
		{
			path: "*",
			element: <WeaponMetaPage />,
			loader: loader as never,
		},
	]);

	return render(<RouterProvider router={router} />, { container });
}

const currentSearchParams = () => new URLSearchParams(window.location.search);
const rowTexts = (container: HTMLElement) =>
	[...container.querySelectorAll('[data-testid="weapon-meta-row"]')].map(
		(row) => row.textContent ?? "",
	);

afterEach(() => {
	window.history.replaceState(null, "", window.location.pathname);
});

describe("WeaponMetaPage", () => {
	test("lists weapons in default pick rate descending order", async () => {
		const screen = await renderPage(() => trenderData);

		await expect.element(screen.getByText("Splattershot")).toBeVisible();

		const rows = rowTexts(screen.container);
		expect(rows[0]).toContain("Splattershot");
		expect(rows[1]).toContain("Luna Blaster");
	});

	test("sorts by name and writes the sort to the URL", async () => {
		const screen = await renderPage(() => trenderData);

		await screen.getByRole("button", { name: "Weapon" }).click();

		await expect.poll(() => currentSearchParams().get("sort")).toBe("name");
		expect(currentSearchParams().get("order")).toBe("asc");
		await expect
			.poll(() => rowTexts(screen.container)[0])
			.toContain("Luna Blaster");
	});

	test("sorts by win rate in both directions", async () => {
		const screen = await renderPage(() => trenderData);

		await screen.getByRole("button", { name: "Win rate" }).click();
		await expect.poll(() => currentSearchParams().get("sort")).toBe("winRate");
		expect(currentSearchParams().get("order")).toBe("asc");
		await expect
			.poll(() => rowTexts(screen.container)[0])
			.toContain("Splattershot");

		await screen.getByRole("button", { name: "Win rate" }).click();
		await expect.poll(() => currentSearchParams().get("sort")).toBe("winRate");
		expect(currentSearchParams().get("order")).toBeNull();
		await expect
			.poll(() => rowTexts(screen.container)[0])
			.toContain("Luna Blaster");
	});

	test("changing a filter updates the URL and the rows", async () => {
		const screen = await renderPage(({ request }) => {
			const { mode } = weaponMetaSearchParams.parse(new URL(request.url));

			return mode === "TC" ? tcLoaderData : trenderData;
		});

		await screen.getByText("TC", { exact: true }).click();

		await expect.poll(() => currentSearchParams().get("mode")).toBe("TC");
		await expect.element(screen.getByText("Carbon Roller")).toBeVisible();
		expect(screen.container.textContent).not.toContain("Splattershot");
	});

	test("falls back to default filters for an invalid filter value", async () => {
		const screen = await renderPage(() => trenderData, "/weapon-meta?mode=TW");

		await expect
			.element(screen.getByRole("radio", { name: /SZ/ }))
			.toBeChecked();
		await expect.element(screen.getByText("Splattershot")).toBeVisible();
	});

	test("shows an empty state without reliable weapons", async () => {
		const screen = await renderPage(() => emptyLoaderData);

		await expect
			.element(screen.getByText(/No weapon meta data yet/))
			.toBeVisible();
		expect(screen.container.querySelector("table")).toBeNull();
	});
});
