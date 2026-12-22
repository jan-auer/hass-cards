import { numericState } from "../../ha/format";
import type { AreaEntry, HomeAssistant } from "../../ha/types";

/** A sensor and the room it's in. */
export interface RoomSensor {
	entityId: string;
	area: AreaEntry;
}

export interface RoomReading extends RoomSensor {
	value: number;
}

export interface HouseSensors {
	temperature: RoomSensor[];
	humidity: RoomSensor[];
	co2: RoomSensor[];
	pm25: RoomSensor[];
}

/**
 * The rooms' sensors: temperature and humidity as chosen in the area settings; CO₂ and fine dust by device
 * class, like HA's area card without hidden and diagnostic ones. Areas without a floor (the garden) aren't rooms.
 */
export function houseSensors(
	hass: HomeAssistant,
	excluded: readonly string[],
): HouseSensors {
	const rooms = Object.values(hass.areas ?? {}).filter(
		(area) => area.floor_id && !excluded.includes(area.area_id),
	);
	const chosen = (key: "temperature_entity_id" | "humidity_entity_id") =>
		rooms.flatMap((area) => {
			const entityId = area[key];
			return entityId ? [{ entityId, area }] : [];
		});
	const candidates = Object.values(hass.entities ?? {}).filter(
		(entry) =>
			entry.entity_id.startsWith("sensor.") &&
			!entry.hidden &&
			!entry.entity_category,
	);
	const ofClass = (deviceClass: string) =>
		candidates.flatMap(({ entity_id: entityId, area_id, device_id }) => {
			if (hass.states[entityId]?.attributes.device_class !== deviceClass)
				return [];
			const areaId = area_id ?? hass.devices?.[device_id ?? ""]?.area_id;
			const area = rooms.find((room) => room.area_id === areaId);
			return area ? [{ entityId, area }] : [];
		});
	return {
		temperature: chosen("temperature_entity_id"),
		humidity: chosen("humidity_entity_id"),
		co2: ofClass("carbon_dioxide"),
		pm25: ofClass("pm25"),
	};
}

/** The current readings, highest first; sensors without one are left out. */
export function readings(
	hass: HomeAssistant,
	sensors: readonly RoomSensor[],
): RoomReading[] {
	return sensors
		.flatMap((sensor) => {
			const value = numericState(hass, sensor.entityId);
			return value === undefined ? [] : [{ ...sensor, value }];
		})
		.sort((a, b) => b.value - a.value);
}

export interface FloorClimate {
	name: string;
	/** Temperatures, warmest room first. */
	rooms: RoomReading[];
	/** Percent, per room. */
	humidities: number[];
}

/** The floors with at least one temperature, top floor first. */
export function floorClimates(
	hass: HomeAssistant,
	{ temperature, humidity }: HouseSensors,
): FloorClimate[] {
	return Object.values(hass.floors ?? {})
		.sort((a, b) => (b.level ?? 0) - (a.level ?? 0))
		.map(({ floor_id, name }) => {
			const onFloor = (sensors: RoomSensor[]) =>
				readings(
					hass,
					sensors.filter(({ area }) => area.floor_id === floor_id),
				);
			return {
				name,
				rooms: onFloor(temperature),
				humidities: onFloor(humidity).map((reading) => reading.value),
			};
		})
		.filter((floor) => floor.rooms.length > 0);
}
