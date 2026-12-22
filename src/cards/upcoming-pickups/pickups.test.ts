import { describe, expect, it } from "vitest";
import { normalizeConfig } from "./config";
import { daysUntil, parseLocalDate, pickupLine, pickupRows } from "./pickups";

// Next pickup per bin, sorted; "Heute"/"Morgen"/"in N Tagen", or "Rausgestellt" up to the dismissed date;
// days are calendar days between local dates.
const CONFIG = normalizeConfig({ type: "custom:upcoming-pickups-card" });

describe("parseLocalDate", () => {
	it("reads YYYY-MM-DD as local midnight, not UTC", () => {
		const date = parseLocalDate("2026-12-09");
		expect(date?.getFullYear()).toBe(2026);
		expect(date?.getMonth()).toBe(11);
		expect(date?.getDate()).toBe(9);
		expect(date?.getHours()).toBe(0);
	});

	it("rejects anything else", () => {
		expect(parseLocalDate("09.12.2026")).toBeUndefined();
		expect(parseLocalDate(undefined)).toBeUndefined();
		expect(parseLocalDate("2026-02-31")).toBeUndefined();
	});
});

describe("daysUntil", () => {
	it("counts calendar days, whatever the time of day", () => {
		expect(daysUntil("2026-11-23", new Date(2026, 10, 23, 23, 59))).toBe(0);
		expect(daysUntil("2026-11-24", new Date(2026, 10, 23, 23, 59))).toBe(1);
		expect(daysUntil("2026-11-24", new Date(2026, 10, 23, 0, 1))).toBe(1);
		expect(daysUntil("2026-12-09", new Date(2026, 10, 23, 8))).toBe(16);
	});

	it("is exact across the DST change", () => {
		expect(daysUntil("2027-03-29", new Date(2027, 2, 27, 12))).toBe(2);
	});
});

describe("pickupRows", () => {
	const now = new Date(2026, 10, 23, 18);
	const pickups = [
		{ bin: "Restmüll", date: "2026-11-23" },
		{ bin: "Altpapier", date: "2026-11-24" },
		{ bin: "Gelber Sack", date: "2026-11-30" },
	];
	const textAndStatus = (dates: string[], lastDismissed: unknown) =>
		pickupRows(
			dates.map((date) => ({ bin: "Restmüll", date })),
			lastDismissed,
			CONFIG,
			now,
		).map((row) => [row.text, row.status]);

	it("shows each bin's icon and colour with its due day", () => {
		expect(pickupRows(pickups, "", CONFIG, now)).toEqual([
			{
				icon: "mdi:trash-can-outline",
				color: "#8E8E93",
				text: "Heute",
				status: "due",
			},
			{
				icon: "mdi:newspaper",
				color: "#FF453A",
				text: "Morgen",
				status: "due",
			},
			{
				icon: "mdi:recycle-variant",
				color: "#F5B800",
				text: "in 7 Tagen",
				status: "later",
			},
		]);
	});

	it("marks the next pickup when nothing is due yet, every bin of that day", () => {
		expect(
			textAndStatus(["2026-12-06", "2026-12-06", "2027-01-18"], "2026-11-22"),
		).toEqual([
			["in 13 Tagen", "next"],
			["in 13 Tagen", "next"],
			["in 56 Tagen", "later"],
		]);
	});

	it("reads Rausgestellt for every bin of the dismissed day; the next open one takes over", () => {
		expect(
			textAndStatus(["2026-11-24", "2026-11-24", "2026-12-08"], "2026-11-24"),
		).toEqual([
			["Rausgestellt", "done"],
			["Rausgestellt", "done"],
			["in 15 Tagen", "next"],
		]);
	});

	it("keeps the first of two consecutive days dismissed while the second is due", () => {
		expect(
			textAndStatus(["2026-11-23", "2026-11-23", "2026-11-24"], "2026-11-23"),
		).toEqual([
			["Rausgestellt", "done"],
			["Rausgestellt", "done"],
			["Morgen", "due"],
		]);
	});

	it("dismisses nothing without a dismissed date", () => {
		expect(textAndStatus(["2026-11-23"], undefined)).toEqual([
			["Heute", "due"],
		]);
	});

	it("gives an unknown bin the grey can", () => {
		const [row] = pickupRows(
			[{ bin: "Bio", date: "2026-11-25" }],
			"",
			CONFIG,
			now,
		);
		expect(row).toMatchObject({
			icon: "mdi:trash-can-outline",
			color: "#8E8E93",
			text: "in 2 Tagen",
		});
	});

	it("shows at most max_rows and skips unreadable or past entries", () => {
		const config = normalizeConfig({
			type: "custom:upcoming-pickups-card",
			max_rows: 2,
		});
		const rows = pickupRows(
			[
				{ bin: "Restmüll", date: "2026-11-22" },
				{ bin: "Restmüll", date: "kaputt" },
				...pickups,
			],
			"",
			config,
			now,
		);
		expect(rows.map((row) => row.text)).toEqual(["Heute", "Morgen"]);
	});

	it("is empty when the attribute is missing", () => {
		expect(pickupRows(undefined, "", CONFIG, now)).toEqual([]);
	});
});

// One line: the next open pickup with its bin's name and date.
describe("pickupLine", () => {
	const now = new Date(2026, 11, 22, 9);
	const pickups = [
		{ bin: "Gelber Sack", date: "2026-12-22" },
		{ bin: "Restmüll", date: "2027-01-05" },
	];
	const line = (entries: unknown, lastDismissed: string) =>
		pickupLine(entries, lastDismissed, CONFIG, now, "de");

	it("shows a pickup due today or tomorrow in words", () => {
		expect(line(pickups, "")).toEqual({
			name: "Gelber Sack",
			icon: "mdi:recycle-variant",
			color: "#F5B800",
			text: "Heute",
			status: "due",
		});
		expect(line([{ bin: "Bio", date: "2026-12-23" }], "")?.text).toBe("Morgen");
	});

	it("moves on to the next one with its date once a pickup is put out", () => {
		expect(line(pickups, "2026-12-22")).toMatchObject({
			name: "Restmüll",
			text: "Di., 5. Jan.",
			status: "next",
		});
	});

	it("reads Rausgestellt while nothing else is known", () => {
		expect(line(pickups.slice(0, 1), "2026-12-22")).toMatchObject({
			name: "Gelber Sack",
			text: "Rausgestellt",
			status: "done",
		});
	});

	it("is empty without pickups", () => {
		expect(line(undefined, "")).toBeUndefined();
		expect(line([{ bin: "Restmüll", date: "2026-12-01" }], "")).toBeUndefined();
	});
});
