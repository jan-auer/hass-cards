import { afterEach, describe, expect, it, vi } from "vitest";
import type { HassEntity, HomeAssistant } from "../../ha/types";
import "./house-climate";
import type { HouseClimateCard } from "./house-climate";

const sensor = (
	entity_id: string,
	state: string,
	device_class: string,
	unit_of_measurement: string,
): HassEntity => ({
	entity_id,
	state,
	attributes: { device_class, unit_of_measurement },
	last_changed: "",
	last_updated: "",
});

const room = (area_id: string, name: string) => ({
	area_id,
	name,
	floor_id: "ground",
	temperature_entity_id: `sensor.${area_id}_t`,
	humidity_entity_id: `sensor.${area_id}_h`,
});

const REGISTRIES = {
	floors: { ground: { floor_id: "ground", name: "Erdgeschoß", level: 0 } },
	areas: {
		kitchen: room("kitchen", "Küche"),
		bedroom: room("bedroom", "Schlafzimmer"),
	},
	devices: {},
	entities: {
		co2: { entity_id: "sensor.bedroom_co2", area_id: "bedroom" },
		pm25: { entity_id: "sensor.kitchen_pm25", area_id: "kitchen" },
	},
};

const STATES = [
	sensor("sensor.kitchen_t", "22.6", "temperature", "°C"),
	sensor("sensor.kitchen_h", "40", "humidity", "%"),
	sensor("sensor.bedroom_t", "20.9", "temperature", "°C"),
	sensor("sensor.bedroom_h", "46", "humidity", "%"),
	sensor("sensor.bedroom_co2", "1189", "carbon_dioxide", "ppm"),
	sensor("sensor.kitchen_pm25", "4.6", "pm25", "μg/m³"),
];

function mockHass(extra: HassEntity[] = []): HomeAssistant {
	return {
		...REGISTRIES,
		states: Object.fromEntries(
			[...STATES, ...extra].map((state) => [state.entity_id, state]),
		),
		language: "de",
		callWS: async <T>(message: Record<string, unknown>) =>
			Object.fromEntries(
				(message.statistic_ids as string[]).map((id) => [
					id,
					[1, 2, 3].map((hours) => ({
						start: Date.now() - hours * 3_600_000,
						mean: hours * 400,
					})),
				]),
			) as T,
	};
}

describe("house-climate-card", () => {
	let card: HouseClimateCard;
	afterEach(() => card?.remove());

	async function mount(changes: HassEntity[] = []): Promise<ShadowRoot> {
		card = document.createElement("house-climate-card") as HouseClimateCard;
		card.setConfig({ type: "custom:house-climate-card" });
		card.hass = mockHass(changes);
		document.body.append(card);
		await vi.waitFor(() =>
			expect(
				card.shadowRoot
					?.querySelector("polyline")
					?.getAttribute("points")
					?.split(" "),
			).toHaveLength(4),
		);
		return card.shadowRoot as ShadowRoot;
	}

	it("shows the floor's range with a dot for the room to air, and the highest air values", async () => {
		const root = await mount();
		const text = (selector: string) =>
			root.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim();
		expect(text(".floors")).toBe("Erdgeschoß 21–23° 43 %");
		expect(root.querySelectorAll(".bar b")).toHaveLength(1);
		expect(root.querySelectorAll(".tick")).toHaveLength(2);
		expect(
			[...root.querySelectorAll(".dot")].map((dot) => dot.className),
		).toEqual(["dot stuffy"]);
		expect(text(".air")).toBe("CO₂ 1.189 ppm Schlafzimmer PM2,5 5 μg/m³ Küche");
		expect(root.querySelectorAll(".over")).toHaveLength(1);
	});

	it("shows one dot instead of a bar when all rooms are equally warm", async () => {
		const root = await mount([
			sensor("sensor.kitchen_t", "20.9", "temperature", "°C"),
			sensor("sensor.bedroom_co2", "600", "carbon_dioxide", "ppm"),
		]);
		expect(root.querySelector(".bar b")).toBeNull();
		expect(root.querySelectorAll(".dot")).toHaveLength(1);
	});

	it.each([
		["orange", "28", "rgb(255, 149, 0)"],
		["blue", "62", "rgb(30, 136, 229)"],
	])("shows the humidity in %s at %s %%", async (_name, percent, color) => {
		const root = await mount([
			sensor("sensor.kitchen_h", percent, "humidity", "%"),
			sensor("sensor.bedroom_h", percent, "humidity", "%"),
		]);
		const humidity = root.querySelector(".humidity") as Element;
		expect(getComputedStyle(humidity).color).toBe(color);
	});

	it("does not re-render when something else in the house changes", async () => {
		await mount();
		const render = vi.spyOn(
			card,
			"render" as keyof HouseClimateCard & "render",
		);
		const next = mockHass([sensor("light.hall", "on", "", "")]);
		for (const state of STATES)
			next.states[state.entity_id] = (card.hass as HomeAssistant).states[
				state.entity_id
			];
		card.hass = next;
		await card.updateComplete;
		expect(render).not.toHaveBeenCalled();
	});
});
