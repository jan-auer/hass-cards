import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { entitiesChanged } from "../../ha/entities";
import { registerCardFeature } from "../../ha/register";
import { stateActive } from "../../ha/state-color";
import type { LovelaceCardConfig, ServiceHass } from "../../ha/types";
import { groupLevel, groupMembers, groupMuted, scaledLevels } from "./volume";

/** How a group's rooms show: behind ⌄ (overview) or always below the group slider. */
export type RoomsMode = "folded" | "open";

export interface GroupVolumeConfig {
	type: string;
	rooms: RoomsMode;
}

// MediaPlayerEntityFeature in HA's frontend (src/data/media-player.ts).
const VOLUME_SET = 4;
const VOLUME_MUTE = 8;

/** HA's own volume slider feature, as each room's row (and the whole row for a speaker playing alone). */
const STOCK_VOLUME = [
	{ type: "media-player-volume-slider", show_mute_button: true },
];

const configForm = {
	schema: [
		{
			name: "rooms",
			selector: {
				select: {
					mode: "dropdown",
					options: [
						{ value: "folded", label: "Räume aufklappbar" },
						{ value: "open", label: "Räume immer offen" },
					],
				},
			},
		},
	],
};

/**
 * A speaker's volume as a card feature (`type: custom:group-volume` in a media player card's `features:`).
 * Playing alone: HA's own volume slider. In a group: one slider for the whole group that keeps the
 * balance between rooms (Sonos' group volume, which HA's Sonos integration doesn't offer), group mute, and
 * HA's own volume slider per room, either behind ⌄ (`rooms: folded`) or always shown (`rooms: open`).
 */
export class GroupVolume extends LitElement {
	static override properties = {
		hass: { attribute: false },
		context: { attribute: false },
		color: { attribute: false },
		_config: { state: true },
		_unfolded: { state: true },
	};

	declare hass?: ServiceHass;
	/** What the host card passes; the feature needs its media player. */
	declare context?: Record<string, unknown>;
	/** The host card's feature colour; handed on to the rooms' sliders. */
	declare color?: string;
	declare _config?: GroupVolumeConfig;
	declare _unfolded: boolean;

	constructor() {
		super();
		this._unfolded = false;
	}

	static getConfigForm() {
		return configForm;
	}

	static getStubConfig(): LovelaceCardConfig {
		return { type: "custom:group-volume", rooms: "folded" };
	}

	setConfig(config: LovelaceCardConfig): void {
		this._config = {
			type: config.type,
			rooms: config.rooms === "open" ? "open" : "folded",
		};
	}

	private get _entity(): string | undefined {
		const entity = this.context?.entity_id;
		return typeof entity === "string" ? entity : undefined;
	}

	/** `hass` changes on every state change in the house; only this speaker's group matters. */
	protected override shouldUpdate(changed: PropertyValues<this>): boolean {
		const entity = this._entity;
		if (entity && changed.size === 1 && changed.has("hass")) {
			const previous = changed.get("hass") as ServiceHass | undefined;
			const watched = new Set([
				...groupMembers(previous, entity),
				...groupMembers(this.hass, entity),
			]);
			return entitiesChanged(previous, this.hass, [...watched]);
		}
		return true;
	}

	override render() {
		const entity = this._entity;
		if (!this._config || !entity || !this.hass?.states[entity]) return nothing;
		const members = groupMembers(this.hass, entity);
		if (members.length < 2) return this._stockRow(entity);
		const folded = this._config.rooms === "folded";
		const showRooms = !folded || this._unfolded;
		return html`
			${this._groupRow(members, folded)}
			${showRooms ? html`<div class="rooms">${members.map((member) => this._room(member))}</div>` : nothing}
		`;
	}

	/*
	 * HA's feature row sets its own --feature-color (the state icon colour); inheriting the host card's keeps
	 * the rooms' sliders in the group slider's colour (the card's colour, e.g. the playing colour).
	 */
	private _stockRow(entity: string) {
		return html`<hui-card-features
			style="--feature-color: inherit"
			.hass=${this.hass}
			.context=${{ entity_id: entity }}
			.color=${this.color}
			.features=${STOCK_VOLUME}
			.position=${"bottom"}
		></hui-card-features>`;
	}

	private _room(member: string) {
		const state = this.hass?.states[member];
		const name = state
			? (this.hass?.formatEntityName?.(state, { type: "area" }) ??
				String(state.attributes.friendly_name ?? member))
			: member;
		return html`<span class="room-name">${name}</span>${this._stockRow(member)}`;
	}

	private _groupRow(members: string[], folded: boolean) {
		const hass = this.hass;
		const lead = hass?.states[members[0]];
		const levels = members.flatMap((id) => {
			const level = hass?.states[id]?.attributes.volume_level;
			return typeof level === "number" ? [level] : [];
		});
		const muted = groupMuted(hass, members);
		const canMute = members.every(
			(id) =>
				Number(hass?.states[id]?.attributes.supported_features ?? 0) &
				VOLUME_MUTE,
		);
		const unavailable = !lead || lead.state === "unavailable";
		return html`<div class="group">
			<ha-control-slider
				class="group"
				.label=${"Gruppenlautstärke"}
				.value=${groupLevel(levels)}
				min="0"
				max="100"
				unit="%"
				.showHandle=${lead ? stateActive(lead) : false}
				.disabled=${unavailable}
				@value-changed=${(event: CustomEvent<{ value: number }>) =>
					this._setGroupLevel(event, members)}
			></ha-control-slider>
			${
				canMute
					? html`<ha-control-button
						class="mute"
						.label=${muted ? "Gruppe laut schalten" : "Gruppe stumm schalten"}
						.disabled=${unavailable}
						@click=${(event: Event) => this._toggleMute(event, members, muted)}
					><ha-icon icon=${muted ? "mdi:volume-off" : "mdi:volume-high"}></ha-icon></ha-control-button>`
					: nothing
			}
			${
				folded
					? html`<ha-control-button
						class="fold"
						.label=${this._unfolded ? "Räume ausblenden" : "Räume zeigen"}
						aria-expanded=${this._unfolded ? "true" : "false"}
						@click=${this._toggleRooms}
					><ha-icon icon=${this._unfolded ? "mdi:chevron-up" : "mdi:chevron-down"}></ha-icon></ha-control-button>`
					: nothing
			}
		</div>`;
	}

	private _setGroupLevel(
		event: CustomEvent<{ value: number }>,
		members: string[],
	) {
		event.stopPropagation();
		const hass = this.hass;
		if (!hass) return;
		const levels = Object.fromEntries(
			members.map((id) => [
				id,
				Number(hass.states[id]?.attributes.volume_level ?? 0),
			]),
		);
		for (const [entity_id, volume_level] of Object.entries(
			scaledLevels(levels, event.detail.value),
		))
			hass.callService("media_player", "volume_set", {
				entity_id,
				volume_level,
			});
	}

	private _toggleMute(event: Event, members: string[], muted: boolean) {
		event.stopPropagation();
		this._haptic();
		this.hass?.callService("media_player", "volume_mute", {
			entity_id: members,
			is_volume_muted: !muted,
		});
	}

	private _toggleRooms = (event: Event) => {
		event.stopPropagation();
		this._haptic();
		this._unfolded = !this._unfolded;
	};

	/** HA's haptic event, as its own feature buttons fire it. */
	private _haptic() {
		this.dispatchEvent(
			new CustomEvent("haptic", {
				detail: "light",
				bubbles: true,
				composed: true,
			}),
		);
	}

	/*
	 * HA's volume slider feature (frontend 20261125.4: hui-media-player-volume-slider-card-feature.ts with
	 * card-features/common/card-feature-styles.ts): ha-control-slider and ha-control-button in the host's
	 * --feature-height, --feature-border-radius and --feature-color, --feature-button-spacing between them;
	 * --ha-card-feature-gap between rows, as between a card's features. Room names in the tile name's type.
	 */
	static override styles = css`
		:host {
			display: flex;
			flex-direction: column;
			gap: var(--ha-card-feature-gap, 12px);
		}
		.group {
			display: flex;
			flex-direction: row;
			gap: var(--feature-button-spacing, 12px);
		}
		ha-control-slider {
			flex: 1;
			min-width: 0;
			--control-slider-color: var(--feature-color);
			--control-slider-background: var(--feature-color);
			--control-slider-background-opacity: 0.2;
			--control-slider-thickness: var(--feature-height, 42px);
			--control-slider-border-radius: var(--feature-border-radius, var(--ha-border-radius-lg, 16px));
		}
		ha-control-button {
			flex: none;
			width: var(--feature-height, 42px);
			height: var(--feature-height, 42px);
			--control-button-border-radius: var(--feature-border-radius, var(--ha-border-radius-lg, 16px));
			--control-button-focus-color: var(--feature-color);
		}
		.rooms {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			gap: var(--ha-card-feature-gap, 12px) var(--feature-button-spacing, 12px);
		}
		.room-name {
			color: var(--primary-text-color);
			font-size: var(--ha-font-size-m, 14px);
			font-weight: var(--ha-font-weight-medium, 500);
			white-space: nowrap;
		}
	`;
}

registerCardFeature("group-volume", GroupVolume, {
	name: "Gruppenlautstärke",
	// A speaker's volume: offered on media players that can set one.
	isSupported: (hass, context) => {
		const entity = context.entity_id;
		if (typeof entity !== "string" || !entity.startsWith("media_player."))
			return false;
		return Boolean(
			Number(hass.states[entity]?.attributes.supported_features ?? 0) &
				VOLUME_SET,
		);
	},
	configurable: true,
});
