import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { dateToDatabaseTimestamp } from "~/utils/dates";
import { UpcomingMetaPanel } from "./UpcomingMetaPanel";

function renderPanel(
	entries: Parameters<typeof UpcomingMetaPanel>[0]["entries"],
) {
	const container = document.body.appendChild(document.createElement("div"));
	container.style.width = "100%";
	const router = createMemoryRouter(
		[
			{
				path: "/",
				element: <UpcomingMetaPanel entries={entries} />,
			},
		],
		{ initialEntries: ["/"] },
	);

	return render(<RouterProvider router={router} />, { container });
}

describe("UpcomingMetaPanel", () => {
	test("lists upcoming tournaments with their predicted weapons", async () => {
		const screen = await renderPanel([
			{
				tournamentId: 7,
				name: "Upcoming Cup",
				url: "/to/7",
				startsAt: dateToDatabaseTimestamp(new Date("2026-06-10T12:00:00Z")),
				bucket: "GOLD",
				weapons: [
					{ weaponId: 40, pickRate: 0.4, winRate: 0.55 },
					{ weaponId: 41, pickRate: 0.2, winRate: 0.45 },
				],
			},
		]);

		await expect
			.element(screen.getByTestId("upcoming-meta-panel"))
			.toBeVisible();
		const tournamentLink = screen.getByRole("link", { name: "Upcoming Cup" });
		expect(tournamentLink.element().getAttribute("href")).toBe("/to/7");
		await expect.element(screen.getByText(/Skill bucket: Gold/)).toBeVisible();
		const weaponLink = screen.getByRole("link", { name: /^Splattershot/ });
		expect(weaponLink.element().getAttribute("href")).toBe("/weapon-meta/40");
		await expect.element(screen.getByText("40%")).toBeVisible();
	});

	test("renders nothing without entries", async () => {
		const screen = await renderPanel([]);

		expect(
			screen.container.querySelector('[data-testid="upcoming-meta-panel"]'),
		).toBeNull();
	});
});
