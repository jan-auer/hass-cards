import { describe, expect, it } from "vitest";
import type { HomeAssistant } from "../../ha/types";
import { normalizeConfig } from "./config";
import { floorClimates, readings, roomSensors } from "./rooms";
import { degreeRange, highestOverTime, temperatureScale } from "./scale";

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

describe("floorClimates", () => {
	it("lists the floors with readings from the top, coolest room first", () => {
		expect(floorClimates(house(), [])).toEqual([
			{
				name: "Erdgeschoß",
				rooms: [
					{ areaId: "bedroom", temperature: 20.4 },
					{ areaId: "kitchen", temperature: 21.8 },
				],
				humidity: 45,
			},
			{
				name: "Keller",
				rooms: [{ areaId: "storage", temperature: 16.2 }],
				humidity: undefined,
			},
		]);
	});

	it("leaves excluded rooms out, and their floor when nothing is left", () => {
		expect(
			floorClimates(house(), ["storage"]).map((floor) => floor.name),
		).toEqual(["Erdgeschoß"]);
	});
});

describe("roomSensors", () => {
	it("finds the visible sensors in rooms, also through their device", () => {
		const hass = house();
		const sensors = roomSensors(hass, "carbon_dioxide", []);
		expect(readings(hass, sensors)).toEqual([
			{ entityId: "sensor.bedroom_co2", areaId: "bedroom", value: 1373 },
			{ entityId: "sensor.kitchen_co2", areaId: "kitchen", value: 548 },
		]);
		expect(roomSensors(hass, "carbon_dioxide", ["bedroom"])).toHaveLength(1);
	});
});

describe("temperatureScale", () => {
	it("shows a little more than the comfort range", () => {
		const at = temperatureScale([], 20, 24);
		expect([at(18), at(25)]).toEqual([0, 100]);
	});

	it("grows to hold a room outside of it", () => {
		const at = temperatureScale(floorClimates(house(), []), 20, 24);
		expect(at(16.2)).toBe(0);
	});
});

describe("degreeRange", () => {
	it("shows whole degrees, once when they're the same", () => {
		expect(degreeRange(20.6, 23.2)).toBe("21–23°");
		expect(degreeRange(20.1, 20.4)).toBe("20°");
	});
});

describe("highestOverTime", () => {
	it("follows whichever room is highest and skips gaps", () => {
		expect(
			highestOverTime([
				[
					{ start: 1, mean: 500 },
					{ start: 2, mean: 700 },
				],
				[
					{ start: 0, mean: 450 },
					{ start: 1, mean: 900 },
					{ start: 2, mean: null },
				],
			]),
		).toEqual([
			{ time: 0, value: 450 },
			{ time: 1, value: 900 },
			{ time: 2, value: 700 },
		]);
	});
});

describe("normalizeConfig", () => {
	const type = "custom:house-climate-card";
	it("needs no options", () => {
		expect(normalizeConfig({ type })).toMatchObject({
			exclude_areas: [],
			comfort_min: 20,
			comfort_max: 24,
			co2_limit: 1000,
			pm25_limit: 15,
		});
	});

	it("rejects options it can't draw", () => {
		expect(() => normalizeConfig({ type, exclude_areas: "lager" })).toThrow(
			/exclude_areas/,
		);
		expect(() => normalizeConfig({ type, comfort_min: 25 })).toThrow(
			/comfort_min/,
		);
		expect(() => normalizeConfig({ type, co2_limit: "viel" })).toThrow(
			/co2_limit/,
		);
	});
});
