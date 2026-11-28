import { describe, expect, it } from "vitest";
import { temperatureColor } from "./palette";

// HA's temperature palette: one colour per °C from −6 (blue) to 42 (red), blended in between.
describe("temperatureColor", () => {
	it("uses HA's colours at whole degrees", () => {
		expect(temperatureColor(-6)).toBe("#249df2");
		expect(temperatureColor(0)).toBe("#22abe6");
		expect(temperatureColor(18)).toBe("#d1be31");
		expect(temperatureColor(30)).toBe("#ee7f24");
		expect(temperatureColor(42)).toBe("#c82c1d");
	});

	it("blends between whole degrees", () => {
		// Halfway between #22abe6 (0 °C) and #22aee4 (1 °C).
		expect(temperatureColor(0.5)).toBe("#22ade5");
	});

	it("holds the ends of the scale", () => {
		expect(temperatureColor(-20)).toBe("#249df2");
		expect(temperatureColor(50)).toBe("#c82c1d");
	});
});
