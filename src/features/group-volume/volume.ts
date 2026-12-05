import type { HomeAssistant } from "../../ha/types";

/**
 * The speakers playing together with `entityId`, in the integration's order (lead first), or just the
 * speaker itself while it plays alone. Members HA doesn't know are left out.
 */
export function groupMembers(
	hass: HomeAssistant | undefined,
	entityId: string,
): string[] {
	const listed = hass?.states[entityId]?.attributes.group_members;
	if (!Array.isArray(listed)) return [entityId];
	const known = listed.filter(
		(id): id is string => typeof id === "string" && !!hass?.states[id],
	);
	return known.length > 1 ? known : [entityId];
}

/** The group's volume in percent: the rooms' average, as the Sonos app shows it. */
export function groupLevel(levels: number[]): number | undefined {
	if (!levels.length) return undefined;
	const sum = levels.reduce((total, level) => total + level, 0);
	return Math.round((sum / levels.length) * 100);
}

/**
 * Each room's new volume (0–1) when the group goes to `target` percent: every room moves by the same
 * factor, so the balance between rooms stays (Sonos' group volume). A room stops at 100 %; while all
 * rooms are silent there is no balance to keep, and every room gets the group value.
 */
export function scaledLevels(
	levels: Record<string, number>,
	target: number,
): Record<string, number> {
	const current = groupLevel(Object.values(levels)) ?? 0;
	const scale = (level: number) =>
		current === 0 ? target / 100 : (level * target) / current;
	return Object.fromEntries(
		Object.entries(levels).map(([id, level]) => [
			id,
			Math.round(Math.min(1, Math.max(0, scale(level))) * 100) / 100,
		]),
	);
}

/** Whether the group is muted: only while every room is. */
export function groupMuted(
	hass: HomeAssistant | undefined,
	members: string[],
): boolean {
	return members.every(
		(id) => hass?.states[id]?.attributes.is_volume_muted === true,
	);
}
