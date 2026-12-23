import { afterEach, describe, expect, it } from "vitest";
import "./upcoming-pickups";
import type { HomeAssistant } from "../../ha/types";
import type { UpcomingPickupsCard } from "./upcoming-pickups";

const ENTITY = "binary_sensor.muell_erinnerung";

function isoDay(offset: number): string {
	const date = new Date();
	date.setDate(date.getDate() + offset);
	return date.toLocaleDateString("sv");
}

describe("upcoming-pickups-card", () => {
	let card: UpcomingPickupsCard;
	afterEach(() => card.remove());

	/** Today's pickup is out already, two more are open. */
	async function mount(config = {}): Promise<HTMLElement[]> {
		card = document.createElement(
			"upcoming-pickups-card",
		) as UpcomingPickupsCard;
		card.setConfig({ type: "custom:upcoming-pickups-card", ...config });
		card.hass = {
			states: {
				[ENTITY]: {
					attributes: {
						pickups: [
							{ bin: "Gelber Sack", date: isoDay(0) },
							{ bin: "Restmüll", date: isoDay(14) },
							{ bin: "Altpapier", date: isoDay(57) },
						],
						last_dismissed: isoDay(0),
					},
				},
			},
		} as unknown as HomeAssistant;
		card.style.width = "355px";
		document.body.append(card);
		await card.updateComplete;
		return [...(card.shadowRoot?.querySelectorAll<HTMLElement>(".row") ?? [])];
	}

	const texts = (rows: HTMLElement[]) =>
		rows.map((row) => row.textContent?.trim());

	it("stacks the pickups unless told otherwise", async () => {
		const [first, second] = await mount();
		expect(second.offsetTop).toBeGreaterThan(first.offsetTop);
		expect(second.offsetLeft).toBe(first.offsetLeft);
		expect(card.getGridOptions()).toMatchObject({ columns: 6, rows: 2 });
	});

	it("shows the same pickups side by side, all texts in full", async () => {
		const rows = await mount({ layout: "side-by-side" });
		expect(texts(rows)).toEqual(["Rausgestellt", "in 14 Tagen", "in 57 Tagen"]);
		expect(new Set(rows.map((row) => row.offsetTop)).size).toBe(1);
		for (const text of rows.map((row) => row.querySelector("span")))
			expect(text?.scrollWidth).toBeLessThanOrEqual(text?.clientWidth ?? 0);
		expect(rows[0].querySelector(".tick")).not.toBeNull();
		expect(card.offsetHeight).toBe(76);
	});

	it("rejects an unknown layout", () => {
		expect(() =>
			card.setConfig({
				type: "custom:upcoming-pickups-card",
				layout: "diagonal",
			}),
		).toThrow("layout");
	});
});
