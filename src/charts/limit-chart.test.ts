import { render } from "lit";
import { describe, expect, it } from "vitest";
import { limitChart } from "./limit-chart";

function draw(values: [time: number, value: number][]) {
	const box = document.createElement("div");
	const points = values.map(([time, value]) => ({ time, value }));
	render(limitChart(points, 1000, 0, 100), box);
	return {
		line: box.querySelector("polyline")?.getAttribute("points"),
		limit: box.querySelector("line")?.getAttribute("y1"),
	};
}

describe("limitChart", () => {
	it("keeps the limit in view while every value is below it", () => {
		expect(
			draw([
				[0, 500],
				[50, 750],
			]),
		).toEqual({ line: "0.00,19.00 50.00,10.00", limit: "1" });
	});

	it("draws values above the limit above its line", () => {
		expect(
			draw([
				[0, 500],
				[100, 1500],
			]),
		).toEqual({ line: "0.00,19.00 100.00,1.00", limit: "10" });
	});
});
