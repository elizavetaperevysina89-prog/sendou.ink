import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { SeasonWeaponMetaMatchCard } from "./SeasonWeaponMetaMatchCard";

function renderCard(
	match: Parameters<typeof SeasonWeaponMetaMatchCard>[0]["match"],
) {
	const container = document.body.appendChild(document.createElement("div"));
	container.style.width = "100%";
	const router = createMemoryRouter(
		[
			{
				path: "/",
				element: <SeasonWeaponMetaMatchCard match={match} />,
			},
		],
		{ initialEntries: ["/"] },
	);

	return render(<RouterProvider router={router} />, { container });
}

describe("SeasonWeaponMetaMatchCard", () => {
	test("shows the match percentage and each weapon's shares", async () => {
		const screen = await renderCard({
			percentage: 88,
			weapons: [
				{
					weaponId: 40,
					usageShare: 0.75,
					pickRate: 0.4,
					winRate: 0.55,
				},
				{
					weaponId: 41,
					usageShare: 0.25,
					pickRate: 0.2,
					winRate: 0.45,
				},
			],
		});

		await expect.element(screen.getByText("88% meta match")).toBeVisible();
		await expect.element(screen.getByText("75% of your picks")).toBeVisible();
		await expect.element(screen.getByText("40% pick rate")).toBeVisible();
		await expect.element(screen.getByText("55% win rate")).toBeVisible();
		const weaponLink = screen.getByRole("link", { name: /^Splattershot/ });
		expect(weaponLink.element().getAttribute("href")).toBe("/weapon-meta/40");
	});
});
