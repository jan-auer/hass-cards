import { numericState } from "../../ha/format";
import type { AreaEntry, HomeAssistant } from "../../ha/types";

export interface RoomTemperature {
	areaId: string;
	temperature: number;
}

export interface FloorClimate {
	name: string;
	/** Coolest room first. */
	rooms: RoomTemperature[];
	/** The rooms' average, in percent. */
	humidity?: number;
}

/** A sensor and the room it's in. */
export interface RoomSensor {
	entityId: string;
	areaId: string;
}

export interface RoomReading extends RoomSensor {
	value: number;
}

function isRoom(
	area: AreaEntry | undefined,
	excluded: readonly string[],
): area is AreaEntry & { floor_id: string } {
	return !!area?.floor_id && !excluded.includes(area.area_id);
}

/** Every room's chosen temperature and humidity sensors (area settings), for change detection. */
export function climateEntities(
	hass: HomeAssistant,
	excluded: readonly string[],
): string[] {
	return Object.values(hass.areas ?? {})
		.filter((area) => isRoom(area, excluded))
		.flatMap((area) => [area.temperature_entity_id, area.humidity_entity_id])
		.filter((id): id is string => !!id);
}

/** The floors with at least one temperature, top floor first. Areas without a floor (the garden) don't count. */
export function floorClimates(
	hass: HomeAssistant,
	excluded: readonly string[],
): FloorClimate[] {
	const areas = Object.values(hass.areas ?? {}).filter((area) =>
		isRoom(area, excluded),
	);
	return Object.values(hass.floors ?? {})
		.sort((a, b) => (b.level ?? 0) - (a.level ?? 0))
		.map((floor) => {
			const rooms: RoomTemperature[] = [];
			const humidities: number[] = [];
			for (const area of areas) {
				if (area.floor_id !== floor.floor_id) continue;
				const temperature = numericState(
					hass,
					area.temperature_entity_id ?? undefined,
				);
				const humidity = numericState(
					hass,
					area.humidity_entity_id ?? undefined,
				);
				if (temperature !== undefined)
					rooms.push({ areaId: area.area_id, temperature });
				if (humidity !== undefined) humidities.push(humidity);
			}
			return {
				name: floor.name,
				rooms: rooms.sort((a, b) => a.temperature - b.temperature),
				humidity: humidities.length
					? humidities.reduce((sum, value) => sum + value, 0) /
						humidities.length
					: undefined,
			};
		})
		.filter((floor) => floor.rooms.length > 0);
}

/** The rooms' sensors of a device class; like HA's area card, without hidden and diagnostic ones. */
export function roomSensors(
	hass: HomeAssistant,
	deviceClass: string,
	excluded: readonly string[],
): RoomSensor[] {
	return Object.values(hass.entities ?? {}).flatMap((entry) => {
		const state = hass.states[entry.entity_id];
		if (
			!entry.entity_id.startsWith("sensor.") ||
			state?.attributes.device_class !== deviceClass ||
			entry.hidden ||
			entry.entity_category
		)
			return [];
		const areaId =
			entry.area_id ?? hass.devices?.[entry.device_id ?? ""]?.area_id;
		return areaId && isRoom(hass.areas?.[areaId], excluded)
			? [{ entityId: entry.entity_id, areaId }]
			: [];
	});
}

/** The current readings, highest first. */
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
