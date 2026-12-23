import { describe, expect, it } from "vitest";
import type { HomeAssistant } from "../../ha/types";
import { temperatureColor } from "../weather/palette";
import { normalizeConfig } from "./config";
import {
	degreeRange,
	highestOverTime,
	roomColor,
	temperatureScale,
} from "./scale";
import { floorClimates, houseSensors, readings } from "./sensors";

const sensor = (entity_id: string, state: string, device_class: string) => ({
	entity_id,
	state,
	attributes: { device_class },
	last_changed: "",
	last_updated: "",
});

const area = (area_id: string, floor_id: string | null) => ({
	area_id,
	name: area_id,
	floor_id,
	temperature_entity_id: `sensor.${area_id}_t`,
	humidity_entity_id: `sensor.${area_id}_h`,
});

function house(): HomeAssistant {
	const states = [
		sensor("sensor.kitchen_t", "21.8", "temperature"),
		sensor("sensor.kitchen_h", "40", "humidity"),
		sensor("sensor.bedroom_t", "20.4", "temperature"),
		sensor("sensor.bedroom_h", "50", "humidity"),
		sensor("sensor.storage_t", "16.2", "temperature"),
		sensor("sensor.loft_t", "unavailable", "temperature"),
		sensor("sensor.garden_t", "6.5", "temperature"),
		sensor("sensor.bedroom_co2", "1373", "carbon_dioxide"),
		sensor("sensor.kitchen_co2", "548", "carbon_dioxide"),
		sensor("sensor.garden_co2", "420", "carbon_dioxide"),
		sensor("sensor.kitchen_co2_raw", "9999", "carbon_dioxide"),
	];
	return {
		states: Object.fromEntries(states.map((state) => [state.entity_id, state])),
		floors: {
			cellar: { floor_id: "cellar", name: "Keller", level: -1 },
			attic: { floor_id: "attic", name: "Dachboden", level: 1 },
			ground: { floor_id: "ground", name: "Erdgeschoß", level: 0 },
		},
		areas: {
			kitchen: area("kitchen", "ground"),
			bedroom: area("bedroom", "ground"),
			storage: area("storage", "cellar"),
			loft: area("loft", "attic"),
			garden: area("garden", null),
		},
		devices: { monitor: { area_id: "bedroom" } },
		entities: {
			a: { entity_id: "sensor.bedroom_co2", device_id: "monitor" },
			b: { entity_id: "sensor.kitchen_co2", area_id: "kitchen" },
			c: { entity_id: "sensor.garden_co2", area_id: "garden" },
			d: {
				entity_id: "sensor.kitchen_co2_raw",
				area_id: "kitchen",
				hidden: true,
			},
		},
	};
}

/** Room and value, highest first. */
const values = (list: ReturnType<typeof readings>) =>
	list.map(({ area, value }) => [area.area_id, value]);

describe("floorClimates", () => {
	const floors = (excluded: string[]) =>
		floorClimates(house(), houseSensors(house(), excluded)).map(
			({ name, rooms, humidities }) => [name, values(rooms), humidities],
		);

	it("lists the floors with readings from the top; the garden isn't a room", () => {
		expect(floors([])).toEqual([
			[
				"Erdgeschoß",
				[
					["kitchen", 21.8],
					["bedroom", 20.4],
				],
				[50, 40],
			],
			["Keller", [["storage", 16.2]], []],
		]);
	});

	it("leaves excluded rooms out, and their floor when nothing is left", () => {
		expect(floors(["storage"]).map(([name]) => name)).toEqual(["Erdgeschoß"]);
	});
});

describe("houseSensors", () => {
	it("finds the visible CO₂ sensors in rooms, also through their device", () => {
		const hass = house();
		const co2 = (excluded: string[]) =>
			values(readings(hass, houseSensors(hass, excluded).co2));
		expect(co2([])).toEqual([
			["bedroom", 1373],
			["kitchen", 548],
		]);
		expect(co2(["bedroom"])).toEqual([["kitchen", 548]]);
	});
});

describe("temperatureScale", () => {
	it("shows a little more than the comfort range", () => {
		const at = temperatureScale([21.8, 20.4]);
		expect([at(18), at(25)]).toEqual([0, 100]);
	});

	it("grows to hold a room outside of it", () => {
		expect(temperatureScale([21.8, 16.2])(16.2)).toBe(0);
	});
});

describe("roomColor", () => {
	it("is green to yellow in the comfort range, blue below and orange above", () => {
		expect(roomColor(16)).toBe(temperatureColor(-4));
		expect(roomColor(20)).toBe(temperatureColor(12));
		expect(roomColor(22)).toBe(temperatureColor(15));
		expect(roomColor(24)).toBe(temperatureColor(18));
		expect(roomColor(28)).toBe(temperatureColor(32));
	});
});

describe("degreeRange", () => {
	it("shows whole degrees, once when they're the same", () => {
		expect(degreeRange(20.6, 23.2)).toBe("21–23°");
		expect(degreeRange(20.1, 20.4)).toBe("20°");
		expect(degreeRange(-7.6, 3)).toBe("−8–3°");
	});
});

describe("highestOverTime", () => {
	it("follows whichever room is highest and skips gaps", () => {
		expect(
			highestOverTime([
				{ start: 1, mean: 500 },
				{ start: 2, mean: 700 },
				{ start: 0, mean: 450 },
				{ start: 1, mean: 900 },
				{ start: 2, mean: null },
			]),
		).toEqual([
			{ time: 0, value: 450 },
			{ time: 1, value: 900 },
			{ time: 2, value: 700 },
		]);
	});
});

describe("normalizeConfig", () => {
	it("rejects rooms that aren't a list", () => {
		expect(() =>
			normalizeConfig({
				type: "custom:house-climate-card",
				exclude_areas: "storage",
			}),
		).toThrow(/exclude_areas/);
	});
});
