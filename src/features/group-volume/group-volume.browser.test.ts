import { afterEach, describe, expect, it, vi } from "vitest";
import type { HassEntity, ServiceHass } from "../../ha/types";
import "./group-volume";
import type { GroupVolume } from "./group-volume";

const KITCHEN = "media_player.kitchen";
const LIVING = "media_player.living";
const GROUP = [KITCHEN, LIVING];
const VOLUME_SET_AND_MUTE = 4 | 8;

function player(
	entity_id: string,
	volume: number,
	group: string[] = [entity_id],
): HassEntity {
	return {
		entity_id,
		state: "playing",
		attributes: {
			volume_level: volume,
			is_volume_muted: false,
			group_members: group,
			supported_features: VOLUME_SET_AND_MUTE,
		},
		last_changed: "2026-12-05T10:00:00Z",
		last_updated: "2026-12-05T10:00:00Z",
	};
}

function grouped(): ServiceHass {
	return {
		states: {
			[KITCHEN]: player(KITCHEN, 0.09, GROUP),
			[LIVING]: player(LIVING, 0.13, GROUP),
		},
		formatEntityName: (entity) =>
			entity.entity_id === KITCHEN ? "Küche" : "Wohnzimmer",
		callService: vi.fn(async () => ({})),
	};
}

let row: GroupVolume;

async function mount(
	hass: ServiceHass,
	config: Record<string, unknown> = {},
	entity = KITCHEN,
): Promise<GroupVolume> {
	row = document.createElement("group-volume") as GroupVolume;
	row.setConfig({ type: "custom:group-volume", ...config });
	row.hass = hass;
	row.context = { entity_id: entity };
	document.body.append(row);
	await row.updateComplete;
	return row;
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
	row.shadowRoot?.querySelector<T>(selector) ?? null;
const $$ = (selector: string) => [
	...(row.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? []),
];
type StockRow = HTMLElement & {
	context: { entity_id: string };
	features: { type: string }[];
};
const stockRows = () => $$("hui-card-features") as StockRow[];
const groupSlider = () =>
	$<HTMLElement & { value?: number }>("ha-control-slider.group");

afterEach(() => row?.remove());

describe("group-volume on a speaker that plays alone", () => {
	it("is HA's own volume slider for that speaker, nothing else", async () => {
		const hass = grouped();
		hass.states[KITCHEN] = player(KITCHEN, 0.2);
		await mount(hass);
		expect(groupSlider()).toBeNull();
		expect(stockRows().map((r) => r.context.entity_id)).toEqual([KITCHEN]);
		expect(stockRows()[0].features).toEqual([
			{ type: "media-player-volume-slider", show_mute_button: true },
		]);
	});
});

describe("group-volume on a group, rooms folded (the Medien page)", () => {
	it("shows one slider for the group at the rooms' average, rooms hidden", async () => {
		await mount(grouped());
		expect(groupSlider()?.value).toBe(11);
		expect(stockRows()).toEqual([]);
	});

	it("opens and closes the rooms with ⌄", async () => {
		await mount(grouped());
		$("ha-control-button.fold")?.click();
		await row.updateComplete;
		expect(stockRows().map((r) => r.context.entity_id)).toEqual(GROUP);
		expect($$(".room-name").map((n) => n.textContent)).toEqual([
			"Küche",
			"Wohnzimmer",
		]);
		$("ha-control-button.fold")?.click();
		await row.updateComplete;
		expect(stockRows()).toEqual([]);
	});

	it("scales every room when the group slider is let go", async () => {
		const hass = grouped();
		await mount(hass);
		groupSlider()?.dispatchEvent(
			new CustomEvent("value-changed", { detail: { value: 22 } }),
		);
		expect(hass.callService).toHaveBeenCalledWith(
			"media_player",
			"volume_set",
			{
				entity_id: KITCHEN,
				volume_level: 0.18,
			},
		);
		expect(hass.callService).toHaveBeenCalledWith(
			"media_player",
			"volume_set",
			{
				entity_id: LIVING,
				volume_level: 0.26,
			},
		);
	});

	it("mutes the whole group", async () => {
		const hass = grouped();
		await mount(hass);
		$("ha-control-button.mute")?.click();
		expect(hass.callService).toHaveBeenCalledWith(
			"media_player",
			"volume_mute",
			{ entity_id: GROUP, is_volume_muted: true },
		);
	});

	it("works the same from a member's card", async () => {
		await mount(grouped(), {}, LIVING);
		expect(groupSlider()?.value).toBe(11);
	});
});

describe("group-volume on a group, rooms open (the music sheet)", () => {
	it("shows the group slider and every room, without ⌄", async () => {
		await mount(grouped(), { rooms: "open" });
		expect(groupSlider()?.value).toBe(11);
		expect($("ha-control-button.fold")).toBeNull();
		expect(stockRows().map((r) => r.context.entity_id)).toEqual(GROUP);
	});
});
