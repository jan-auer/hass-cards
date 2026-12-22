import type { ActionConfig, LovelaceCardConfig } from "../../ha/types";

/** `house-climate-card` config after defaults. Floors, rooms and sensors come from HA's registries. */
export interface HouseClimateConfig {
	/** Rooms that don't count, e.g. unheated ones. */
	exclude_areas: string[];
	tap_action: ActionConfig;
}

/** Validate a user config. Throws only when the card can't render, so HA shows its error card. */
export function normalizeConfig(
	config: LovelaceCardConfig,
): HouseClimateConfig {
	const excluded = config.exclude_areas ?? [];
	if (!Array.isArray(excluded))
		throw new Error("house-climate-card: `exclude_areas` muss eine Liste sein");
	return {
		exclude_areas: excluded,
		tap_action: (config.tap_action as ActionConfig | undefined) ?? {
			action: "none",
		},
	};
}

const LABELS: Record<string, string> = {
	exclude_areas: "Räume auslassen",
	tap_action: "Beim Tippen",
};

/** HA renders this with its own form. */
export const configForm = {
	schema: [
		{ name: "exclude_areas", selector: { area: { multiple: true } } },
		{ name: "tap_action", selector: { ui_action: {} } },
	],
	computeLabel: (field: { name: string }) => LABELS[field.name],
	assertConfig: (config: LovelaceCardConfig) => {
		normalizeConfig(config);
	},
};
