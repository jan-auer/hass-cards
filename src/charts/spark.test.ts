import { describe, expect, it } from "vitest";
import { curveRange, guideValues } from "./spark";

describe("curveRange", () => {
	it("spans the values when they move more than the minimum", () => {
		expect(curveRange([9.6, 23.3, 12], 8)).toEqual({ low: 9.6, high: 23.3 });
	});

	// A calm day stays flat: the height covers at least the minimum span, centred on the values.
	it("widens a calm day to the minimum span around its middle", () => {
		expect(curveRange([-2.5, 0.5, -1], 8)).toEqual({ low: -5, high: 3 });
	});
});

// Two or three round values inside the range, 1°, 2°, 5° or 10° apart.
describe("guideValues", () => {
	it("steps by 1° on a calm range", () => {
		expect(guideValues(-2.5, 0.5)).toEqual([-2, -1, 0]);
	});

	it("steps by 5° on a mild day", () => {
		expect(guideValues(9.6, 23.3)).toEqual([10, 15, 20]);
	});

	it("steps by 5° on a hot day", () => {
		expect(guideValues(17.3, 30.8)).toEqual([20, 25, 30]);
	});

	it("steps by 10° on a wide range", () => {
		expect(guideValues(-8, 22)).toEqual([0, 10, 20]);
	});
});
