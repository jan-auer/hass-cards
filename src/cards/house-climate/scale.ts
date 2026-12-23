import type { ChartPoint } from "../../charts/limit-chart";
import { degrees } from "../forecast-days/scale";
import type { HourlyStat } from "../weather/history";
import { temperatureColor } from "../weather/palette";

/** The comfort range, °C. */
export const COMFORT = { min: 20, max: 24 };

/** Position in % on a scale a little wider than the comfort range; it grows when a room is outside. */
export function temperatureScale(
	temperatures: readonly number[],
): (temperature: number) => number {
	const low = Math.min(COMFORT.min - 2, ...temperatures);
	const high = Math.max(COMFORT.max + 1, ...temperatures);
	return (temperature) => ((temperature - low) / (high - low)) * 100;
}

/** Indoor °C and the outdoor °C whose colour it gets: green to yellow in the comfort range, blue only below it. */
const ROOM_COLORS = [
	[16, -4],
	[COMFORT.min, 12],
	[COMFORT.max, 18],
	[28, 32],
];

/** The forecast's colours, squeezed to room temperatures. */
export function roomColor(temperature: number): string {
	const above = ROOM_COLORS.findIndex(([indoor]) => temperature <= indoor);
	const next = above < 0 ? ROOM_COLORS.length - 1 : Math.max(1, above);
	const [fromIndoor, fromOutdoor] = ROOM_COLORS[next - 1];
	const [toIndoor, toOutdoor] = ROOM_COLORS[next];
	const share = (temperature - fromIndoor) / (toIndoor - fromIndoor);
	return temperatureColor(fromOutdoor + share * (toOutdoor - fromOutdoor));
}

/** The colours along a bar from `low` to `high`. */
export function roomColors(low: number, high: number): string[] {
	return Array.from({ length: 9 }, (_, step) =>
		roomColor(low + ((high - low) * step) / 8),
	);
}

/** "21–23°", or "20°" when both round to the same degree. */
export function degreeRange(low: number, high: number): string {
	const [from, to] = [degrees(low), degrees(high)];
	return from === to ? to : `${from.replace("°", "")}–${to}`;
}

/** The highest mean of all sensors at every step, oldest first. */
export function highestOverTime(rows: readonly HourlyStat[]): ChartPoint[] {
	const highest = new Map<number, number>();
	for (const { start, mean } of rows)
		if (typeof mean === "number")
			highest.set(start, Math.max(mean, highest.get(start) ?? mean));
	return [...highest]
		.map(([time, value]) => ({ time, value }))
		.sort((a, b) => a.time - b.time);
}
