import { UNKNOWN_BIN, type UpcomingPickupsConfig } from "./config";

/** `due`: today or tomorrow, still to do; `next`: the nearest one when nothing is due; `done`: dismissed. */
export type PickupStatus = "due" | "next" | "later" | "done";

/** One row of the card: the bin's icon in its colour and the due text. */
export interface PickupRow {
	icon: string;
	color: string;
	text: string;
	status: PickupStatus;
}

/** The one-line form: a row with the bin's name; an open pickup from the day after tomorrow on shows its date. */
export interface PickupLine extends PickupRow {
	name: string;
}

const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` as local midnight (`new Date("2026-12-09")` would be UTC midnight). */
export function parseLocalDate(value: unknown): Date | undefined {
	if (typeof value !== "string") return undefined;
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!match) return undefined;
	const [year, month, day] = match.slice(1).map(Number);
	const date = new Date(year, month - 1, day);
	return date.getMonth() === month - 1 && date.getDate() === day
		? date
		: undefined;
}

/** Calendar days from `now`'s local date to `value`; rounded so a DST day (23 or 25 h) still counts as one. */
export function daysUntil(value: unknown, now: Date): number | undefined {
	const date = parseLocalDate(value);
	if (!date) return undefined;
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	return Math.round((date.getTime() - today.getTime()) / DAY_MS);
}

function dueText(days: number): string {
	if (days === 0) return "Heute";
	if (days === 1) return "Morgen";
	return `in ${days} Tagen`;
}

/** "Di., 5. Jan." */
function dateText(date: Date, language: string): string {
	return date.toLocaleDateString(language, {
		weekday: "short",
		day: "numeric",
		month: "short",
	});
}

/**
 * The rows for the entity's `pickups` (already sorted, next pickup per bin). Pickups up to `lastDismissed`
 * (`YYYY-MM-DD`) are done. Entries without a readable date or in the past are skipped; at most `max_rows`.
 */
export function pickupRows(
	pickups: unknown,
	lastDismissed: unknown,
	config: UpcomingPickupsConfig,
	now: Date,
): PickupRow[] {
	if (!Array.isArray(pickups)) return [];
	const dismissedDays = daysUntil(lastDismissed, now) ?? -1;
	const rows: PickupRow[] = [];
	let nextDays: number | undefined;
	for (const entry of pickups as Record<string, unknown>[]) {
		if (rows.length >= config.max_rows) break;
		const days = daysUntil(entry?.date, now);
		if (days === undefined || days < 0) continue;
		const bin =
			config.bins.find((candidate) => candidate.name === entry.bin) ??
			UNKNOWN_BIN;
		let status: PickupStatus = "done";
		if (days > dismissedDays) {
			nextDays ??= days;
			status = days <= 1 ? "due" : days === nextDays ? "next" : "later";
		}
		const text = status === "done" ? "Rausgestellt" : dueText(days);
		rows.push({ icon: bin.icon, color: bin.color, text, status });
	}
	return rows;
}

/** The next open pickup; while every known one is done, the first of those. */
export function pickupLine(
	pickups: unknown,
	lastDismissed: unknown,
	config: UpcomingPickupsConfig,
	now: Date,
	language: string,
): PickupLine | undefined {
	if (!Array.isArray(pickups)) return undefined;
	const lines = (pickups as Record<string, unknown>[]).flatMap((entry) => {
		const date = parseLocalDate(entry?.date);
		const [row] = pickupRows([entry], lastDismissed, config, now);
		if (!date || !row) return [];
		const showsDate =
			row.status !== "done" && (daysUntil(entry.date, now) ?? 0) > 1;
		return [
			{
				...row,
				name: String(entry.bin ?? ""),
				text: showsDate ? dateText(date, language) : row.text,
			},
		];
	});
	return lines.find((line) => line.status !== "done") ?? lines[0];
}
