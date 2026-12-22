import type { HomeAssistant } from "./types";

/** One statistics row; which values it has depends on the requested types. */
export interface StatisticsRow {
	start: number;
	mean?: number | null;
	min?: number | null;
	max?: number | null;
	change?: number | null;
}

export interface StatisticsQuery {
	/** Epoch ms. */
	start: number;
	period: "5minute" | "hour" | "day";
	types: readonly ("mean" | "min" | "max" | "change")[];
}

/** Statistics rows per id, through the documented recorder API. HA sends `start` as epoch ms (older versions: an ISO string). */
export async function fetchStatistics(
	hass: HomeAssistant,
	statisticIds: readonly string[],
	{ start, period, types }: StatisticsQuery,
): Promise<Record<string, StatisticsRow[]>> {
	if (!hass.callWS) throw new Error("hass.callWS fehlt");
	const result = await hass.callWS<
		Record<
			string,
			Array<Omit<StatisticsRow, "start"> & { start: number | string }>
		>
	>({
		type: "recorder/statistics_during_period",
		start_time: new Date(start).toISOString(),
		statistic_ids: statisticIds,
		period,
		types,
	});
	return Object.fromEntries(
		Object.entries(result).map(([id, rows]) => [
			id,
			rows.map((row) => ({
				...row,
				start:
					typeof row.start === "number" ? row.start : Date.parse(row.start),
			})),
		]),
	);
}
