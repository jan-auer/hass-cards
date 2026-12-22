import { describe, expect, it } from "vitest";
import { limitChartGeometry } from "./limit-chart";

const SPAN = { start: 0, end: 100, limit: 1000 };

describe("limitChartGeometry", () => {
	it("keeps the limit in view while every value is below it", () => {
		const { line, limitY } = limitChartGeometry(
			[
				{ time: 0, value: 500 },
				{ time: 50, value: 750 },
			],
			SPAN,
		);
		expect(limitY).toBe(1);
		expect(line).toEqual([
			[0, 19],
			[50, 10],
		]);
	});

	it("draws values above the limit above its line", () => {
		const { line, limitY } = limitChartGeometry(
			[
				{ time: 0, value: 500 },
				{ time: 100, value: 1500 },
			],
			SPAN,
		);
		expect(limitY).toBe(10);
		expect(line[1]).toEqual([100, 1]);
	});

	it("leaves out points outside the time span", () => {
		const { line } = limitChartGeometry(
			[
				{ time: -5, value: 600 },
				{ time: 100, value: 500 },
			],
			SPAN,
		);
		expect(line).toHaveLength(1);
	});
});
