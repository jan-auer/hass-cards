import type { ActionConfig, LovelaceCardConfig } from "../../ha/types";

/**
 * `house-climate-card` config after defaults. Floors, rooms and sensors come from HA's registries.
 *
 *   type: custom:house-climate-card
 *   exclude_areas: [storage]
 *   comfort_min: 20
 *   comfort_max: 24
 *   co2_limit: 1000
 *   pm25_limit: 15
 */
export interface HouseClimateConfig {
	/** Rooms that don't count, e.g. unheated ones. */
	exclude_areas: string[];
	comfort_min: number;
	comfort_max: number;
	co2_limit: number;
	pm25_limit: number;
	tap_action: ActionConfig;
}

const NUMBERS = {
	comfort_min: 20,
	comfort_max: 24,
	co2_limit: 1000,
	pm25_limit: 15,
} as const;

/** Validate a user config. Throws only when the card can't render, so HA shows its error card. */
export function normalizeConfig(
	config: LovelaceCardConfig,
): HouseClimateConfig {
	const fail = (what: string) => new Error(`house-climate-card: ${what}`);
	const number = (key: keyof typeof NUMBERS) => {
		const value = Number(config[key] ?? NUMBERS[key]);
		if (!Number.isFinite(value)) throw fail(`\`${key}\` muss eine Zahl sein`);
		return value;
	};
	const excluded = config.exclude_areas ?? [];
	if (!Array.isArray(excluded))
		throw fail("`exclude_areas` muss eine Liste sein");
	const comfort_min = number("comfort_min");
	const comfort_max = number("comfort_max");
	if (comfort_min >= comfort_max)
		throw fail("`comfort_min` muss kleiner als `comfort_max` sein");
	return {
		exclude_areas: excluded.map(String),
		comfort_min,
		comfort_max,
		co2_limit: number("co2_limit"),
		pm25_limit: number("pm25_limit"),
		tap_action: (config.tap_action as ActionConfig | undefined) ?? {
			action: "none",
		},
	};
}

const LABELS: Record<string, string> = {
	exclude_areas: "Räume auslassen",
	comfort_min: "Wohlfühlbereich ab",
	comfort_max: "Wohlfühlbereich bis",
	co2_limit: "Grenzwert CO₂",
	pm25_limit: "Grenzwert PM2,5",
	tap_action: "Beim Tippen",
};

const numberField = (name: keyof typeof NUMBERS, unit: string) => ({
	name,
	selector: { number: { mode: "box", unit_of_measurement: unit } },
});

/** HA renders this with its own form. */
export const configForm = {
	schema: [
		{ name: "exclude_areas", selector: { area: { multiple: true } } },
		{
			type: "grid",
			name: "",
			schema: [
				numberField("comfort_min", "°C"),
				numberField("comfort_max", "°C"),
				numberField("co2_limit", "ppm"),
				numberField("pm25_limit", "μg/m³"),
			],
		},
		{ name: "tap_action", selector: { ui_action: {} } },
	],
	computeLabel: (field: { name: string }) => LABELS[field.name],
	assertConfig: (config: LovelaceCardConfig) => {
		normalizeConfig(config);
	},
};
