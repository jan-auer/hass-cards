import type { ChartPoint } from "../../charts/limit-chart";
import type { StatisticsRow } from "../../ha/statistics";
import type { FloorClimate } from "./rooms";

/** Degrees the bar shows below and above the comfort range. */
const BELOW_COMFORT = 2;
const ABOVE_COMFORT = 1;

/** Position in % on the scale all floors share; it grows when a room is outside. */
export function temperatureScale(
	floors: readonly FloorClimate[],
	comfortMin: number,
	comfortMax: number,
): (temperature: number) => number {
	const temperatures = floors.flatMap((floor) =>
		floor.rooms.map((room) => room.temperature),
	);
	const low = Math.min(comfortMin - BELOW_COMFORT, ...temperatures);
	const high = Math.max(comfortMax + ABOVE_COMFORT, ...temperatures);
	return (temperature) => ((temperature - low) / (high - low)) * 100;
}

/** "21–23°", or "20°" when the rooms round to the same degree. */
export function degreeRange(low: number, high: number): string {
	const [from, to] = [low, high].map((value) =>
		String(Math.round(value)).replace("-", "−"),
	);
	return from === to ? `${from}°` : `${from}–${to}°`;
}

/** The highest mean of all sensors at every step, oldest first. */
export function highestOverTime(
	series: readonly (readonly StatisticsRow[])[],
): ChartPoint[] {
	const byTime = new Map<number, number>();
	for (const { start, mean } of series.flat())
		if (typeof mean === "number")
			byTime.set(start, Math.max(mean, byTime.get(start) ?? mean));
	return [...byTime]
		.map(([time, value]) => ({ time, value }))
		.sort((a, b) => a.time - b.time);
}
