import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { TournamentWeaponMetaCard } from "./TournamentWeaponMetaCard";

function renderCard(
	weapons: Parameters<typeof TournamentWeaponMetaCard>[0]["weapons"],
) {
	const container = document.body.appendChild(document.createElement("div"));
	container.style.width = "100%";
	const router = createMemoryRouter(
		[
			{
				path: "/",
				element: <TournamentWeaponMetaCard weapons={weapons} />,
			},
		],
		{ initialEntries: ["/"] },
	);

	return render(<RouterProvider router={router} />, { container });
}

describe("TournamentWeaponMetaCard", () => {
	test("lists weapons linking to their weapon meta pages with rates", async () => {
		const screen = await renderCard([
			{ weaponId: 40, pickRate: 0.4, winRate: 0.55 },
			{ weaponId: 41, pickRate: 0.2, winRate: 0.5 },
		]);

		const splattershot = screen.getByRole("link", { name: /^Splattershot/ });
		await expect.element(splattershot).toBeVisible();
		expect(splattershot.element().getAttribute("href")).toBe("/weapon-meta/40");
		await expect
			.element(screen.getByRole("link", { name: /^Tentatek Splattershot/ }))
			.toHaveAttribute("href", "/weapon-meta/41");
		await expect.element(screen.getByText("40%")).toBeVisible();
		await expect.element(screen.getByText("55%")).toBeVisible();
	});

	test("renders nothing without weapons", async () => {
		const screen = await renderCard([]);

		expect(
			screen.container.querySelector(
				'[data-testid="tournament-weapon-meta-card"]',
			),
		).toBeNull();
	});
});
