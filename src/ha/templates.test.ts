import { describe, expect, it } from "vitest";
import { resultAsBoolean } from "./templates";

describe("resultAsBoolean", () => {
	it("is true for what HA's conditions count as true", () => {
		for (const result of [true, 1, 2.5, "true", "On", " yes ", "1", "enable"])
			expect(resultAsBoolean(result)).toBe(true);
	});

	it("is false for everything else", () => {
		for (const result of [
			false,
			0,
			"false",
			"off",
			"",
			"maybe",
			null,
			undefined,
			[true],
		])
			expect(resultAsBoolean(result)).toBe(false);
	});
});
