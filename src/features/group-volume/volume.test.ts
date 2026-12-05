import { describe, expect, it } from "vitest";
import type { HassEntity, HomeAssistant } from "../../ha/types";
import { groupLevel, groupMembers, groupMuted, scaledLevels } from "./volume";

function player(
	entity_id: string,
	attributes: Record<string, unknown> = {},
): HassEntity {
	return {
		entity_id,
		state: "playing",
		attributes,
		last_changed: "2026-12-05T10:00:00Z",
		last_updated: "2026-12-05T10:00:00Z",
	};
}

function hassWith(...players: HassEntity[]): HomeAssistant {
	return {
		states: Object.fromEntries(players.map((p) => [p.entity_id, p])),
	};
}

describe("groupMembers", () => {
	it("lists the group in the integration's order, lead first", () => {
		const hass = hassWith(
			player("media_player.kitchen", {
				group_members: ["media_player.kitchen", "media_player.living"],
			}),
			player("media_player.living", {
				group_members: ["media_player.kitchen", "media_player.living"],
			}),
		);
		expect(groupMembers(hass, "media_player.living")).toEqual([
			"media_player.kitchen",
			"media_player.living",
		]);
	});

	it("is just the speaker itself when it plays alone", () => {
		const hass = hassWith(
			player("media_player.kitchen", {
				group_members: ["media_player.kitchen"],
			}),
		);
		expect(groupMembers(hass, "media_player.kitchen")).toEqual([
			"media_player.kitchen",
		]);
	});

	it("leaves out members HA doesn't know (yet)", () => {
		const hass = hassWith(
			player("media_player.kitchen", {
				group_members: ["media_player.kitchen", "media_player.gone"],
			}),
		);
		expect(groupMembers(hass, "media_player.kitchen")).toEqual([
			"media_player.kitchen",
		]);
	});
});

describe("groupLevel", () => {
	it("is the rooms' average, in percent, like the Sonos app", () => {
		expect(groupLevel([0.09, 0.13])).toBe(11);
	});

	it("is undefined while no room reports a volume", () => {
		expect(groupLevel([])).toBeUndefined();
	});
});

describe("scaledLevels", () => {
	it("moves every room by the same factor, so the balance stays", () => {
		// Average 10 %; the group goes to 20 %: both rooms double.
		expect(scaledLevels({ a: 0.08, b: 0.12 }, 20)).toEqual({
			a: 0.16,
			b: 0.24,
		});
	});

	it("stops a room at 100 %", () => {
		expect(scaledLevels({ a: 0.2, b: 0.8 }, 75)).toEqual({ a: 0.3, b: 1 });
	});

	it("sets every room to the group value when all are silent", () => {
		expect(scaledLevels({ a: 0, b: 0 }, 15)).toEqual({ a: 0.15, b: 0.15 });
	});

	it("silences every room at 0 %", () => {
		expect(scaledLevels({ a: 0.09, b: 0.13 }, 0)).toEqual({ a: 0, b: 0 });
	});
});

describe("groupMuted", () => {
	it("is muted only while every room is muted", () => {
		const hass = hassWith(
			player("media_player.a", { is_volume_muted: true }),
			player("media_player.b", { is_volume_muted: false }),
		);
		expect(groupMuted(hass, ["media_player.a", "media_player.b"])).toBe(false);
		expect(groupMuted(hass, ["media_player.a"])).toBe(true);
	});
});
