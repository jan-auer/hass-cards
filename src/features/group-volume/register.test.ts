import { describe, expect, it } from "vitest";
import type { HomeAssistant } from "../../ha/types";
import "./group-volume";

// group-volume is a speaker's volume: the feature picker offers it only on media player cards.
describe("group-volume in the feature picker", () => {
	const entry = window.customCardFeatures?.find(
		(feature) => feature.type === "group-volume",
	);
	const hass = { states: {} } as HomeAssistant;

	it("is supported on media player cards", () => {
		expect(
			entry?.isSupported?.(hass, { entity_id: "media_player.kitchen" }),
		).toBe(true);
	});

	it("isn't offered elsewhere", () => {
		expect(entry?.isSupported?.(hass, { entity_id: "light.kitchen" })).toBe(
			false,
		);
		expect(entry?.isSupported?.(hass, {})).toBe(false);
	});
});
