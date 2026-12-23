import { describe, expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { LineChart } from "./LineChart";

const point = { x: new Date("2026-01-01T00:00:00Z").getTime(), y: 0.25 };

function renderChart(points: Array<{ x: number; y: number }>) {
	return render(
		<LineChart
			series={[{ label: "Splattershot", points }]}
			xAxis={{ type: "date" }}
			formatValue={(value) => `${Math.round(value * 100)}%`}
			ariaLabel="Pick rate"
		/>,
	);
}

describe("LineChart", () => {
	test("draws a visible dot for a single-point series", async () => {
		const screen = await renderChart([point]);

		const dots = screen.container.querySelectorAll("circle");
		expect(dots).toHaveLength(1);
		expect(dots[0]?.getAttribute("cx")).toBe("50%");
		expect(dots[0]?.getAttribute("cy")).toBe("50%");
	});

	test("draws no dots for a multi-point series", async () => {
		const screen = await renderChart([
			point,
			{ x: point.x + 86_400_000, y: 0.3 },
		]);

		expect(screen.container.querySelectorAll("circle")).toHaveLength(0);
	});
});
