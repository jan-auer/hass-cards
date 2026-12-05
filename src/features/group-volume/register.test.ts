import { describe, expect, it } from "vitest";
import type { HomeAssistant } from "../../ha/types";
import "./group-volume";

// group-volume is a speaker's volume: the feature picker offers it only on media players that can set one.
describe("group-volume in the feature picker", () => {
	const entry = window.customCardFeatures?.find(
		(feature) => feature.type === "group-volume",
	);
	const hass = {
		states: {
			"media_player.kitchen": {
				entity_id: "media_player.kitchen",
				state: "paused",
				attributes: { supported_features: 4 },
				last_changed: "",
				last_updated: "",
			},
			"media_player.tv": {
				entity_id: "media_player.tv",
				state: "off",
				attributes: { supported_features: 0 },
				last_changed: "",
				last_updated: "",
			},
		},
	} as HomeAssistant;

	it("is supported on speakers with a volume", () => {
		expect(
			entry?.isSupported?.(hass, { entity_id: "media_player.kitchen" }),
		).toBe(true);
	});

	it("isn't offered elsewhere", () => {
		expect(entry?.isSupported?.(hass, { entity_id: "media_player.tv" })).toBe(
			false,
		);
		expect(entry?.isSupported?.(hass, { entity_id: "light.kitchen" })).toBe(
			false,
		);
		expect(entry?.isSupported?.(hass, {})).toBe(false);
	});
});
