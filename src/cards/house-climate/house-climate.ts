import {
	css,
	html,
	LitElement,
	nothing,
	type PropertyValues,
	type TemplateResult,
} from "lit";
import { limitChart, limitChartStyles } from "../../charts/limit-chart";
import { fireHassAction } from "../../ha/actions";
import { entitiesChanged } from "../../ha/entities";
import { decimal, languageOf } from "../../ha/format";
import { registerCard } from "../../ha/register";
import { fetchStatistics, type StatisticsRow } from "../../ha/statistics";
import { HAIRLINE, NEUTRAL_TRACK } from "../../ha/theme";
import type { HomeAssistant, LovelaceCardConfig } from "../../ha/types";
import { configForm, type HouseClimateConfig, normalizeConfig } from "./config";
import {
	climateEntities,
	type FloorClimate,
	floorClimates,
	type RoomSensor,
	readings,
	roomSensors,
} from "./rooms";
import { degreeRange, highestOverTime, temperatureScale } from "./scale";

/** HA writes 5-minute statistics, so more often shows nothing new. */
const REFRESH_MS = 5 * 60_000;
const CHART_MS = 24 * 3_600_000;
const REGISTRIES = ["areas", "floors", "entities", "devices"] as const;

interface AirSensors {
	co2: RoomSensor[];
	pm25: RoomSensor[];
}

/**
 * The whole house's climate: per floor a bar from the coolest to the warmest room over the comfort range, with a
 * dot per room (orange: time to air) and the average humidity; below, the highest CO₂ and fine dust of the last
 * 24 h against their limits.
 */
export class HouseClimateCard extends LitElement {
	static override properties = {
		_config: { state: true },
		_history: { state: true },
		hass: { attribute: false },
	};

	declare _config?: HouseClimateConfig;
	declare _history?: Record<string, StatisticsRow[]>;
	declare hass?: HomeAssistant;

	private _air: AirSensors = { co2: [], pm25: [] };
	private _watched: string[] = [];
	private _timer?: ReturnType<typeof setInterval>;

	static getConfigForm() {
		return configForm;
	}

	static getStubConfig(): Partial<HouseClimateConfig> {
		return {};
	}

	setConfig(config: LovelaceCardConfig): void {
		this._config = normalizeConfig(config);
	}

	getCardSize(): number {
		return 3;
	}

	getGridOptions() {
		return { columns: 12, min_columns: 6 };
	}

	override connectedCallback(): void {
		super.connectedCallback();
		if (this.hasUpdated) this._refresh();
		this._timer = setInterval(() => this._refresh(), REFRESH_MS);
	}

	override disconnectedCallback(): void {
		super.disconnectedCallback();
		clearInterval(this._timer);
	}

	/** `hass` changes on every state change in the house; only the rooms' climate sensors and the registries matter. */
	protected override shouldUpdate(changed: PropertyValues<this>): boolean {
		if (changed.size === 1 && changed.has("hass")) {
			const previous = changed.get("hass") as HomeAssistant | undefined;
			return (
				this._registriesChanged(previous) ||
				entitiesChanged(previous, this.hass, this._watched)
			);
		}
		return true;
	}

	protected override willUpdate(changed: PropertyValues): void {
		const previous = changed.get("hass") as HomeAssistant | undefined;
		if (
			changed.has("_config") ||
			(changed.has("hass") && this._registriesChanged(previous))
		)
			this._refresh();
	}

	private _registriesChanged(previous: HomeAssistant | undefined): boolean {
		return REGISTRIES.some((key) => previous?.[key] !== this.hass?.[key]);
	}

	/** Look the sensors up again and load their last 24 h. */
	private _refresh(): void {
		const { hass, _config: config } = this;
		if (!hass || !config) return;
		const excluded = config.exclude_areas;
		this._air = {
			co2: roomSensors(hass, "carbon_dioxide", excluded),
			pm25: roomSensors(hass, "pm25", excluded),
		};
		const airEntities = [...this._air.co2, ...this._air.pm25].map(
			(sensor) => sensor.entityId,
		);
		this._watched = [...climateEntities(hass, excluded), ...airEntities];
		if (!airEntities.length) return;
		fetchStatistics(hass, airEntities, {
			start: Date.now() - CHART_MS,
			period: "5minute",
			types: ["mean"],
		})
			.then((history) => {
				this._history = history;
			})
			.catch((error: unknown) => {
				// The card still shows the current values; only the charts are missing.
				console.warn("house-climate-card: Verlauf nicht geladen", error);
			});
	}

	private _tap(): void {
		const action = this._config?.tap_action;
		if (action && action.action !== "none") fireHassAction(this, action);
	}

	private _key(event: KeyboardEvent): void {
		if (event.key !== "Enter" && event.key !== " ") return;
		event.preventDefault();
		this._tap();
	}

	override render() {
		const { hass, _config: config } = this;
		if (!hass || !config) return nothing;
		const floors = floorClimates(hass, config.exclude_areas);
		const tappable = config.tap_action.action !== "none";
		const charts = [
			this._renderAir(hass, "CO₂", this._air.co2, config.co2_limit),
			this._renderAir(
				hass,
				hass.localize?.("component.sensor.entity_component.pm25.name") ||
					"PM2,5",
				this._air.pm25,
				config.pm25_limit,
			),
		].filter((chart) => chart !== nothing);
		return html`<ha-card
			role=${tappable ? "button" : nothing}
			tabindex=${tappable ? "0" : nothing}
			aria-label=${tappable ? "Raumklima" : nothing}
			@click=${this._tap}
			@keydown=${this._key}
		>
			<div class="floors">${this._renderFloors(hass, config, floors)}</div>
			${charts.length ? html`<div class="air">${charts}</div>` : nothing}
		</ha-card>`;
	}

	private _renderFloors(
		hass: HomeAssistant,
		config: HouseClimateConfig,
		floors: readonly FloorClimate[],
	): TemplateResult[] {
		const { comfort_min, comfort_max, co2_limit } = config;
		const at = temperatureScale(floors, comfort_min, comfort_max);
		const stuffy = new Set(
			readings(hass, this._air.co2)
				.filter((reading) => reading.value >= co2_limit)
				.map((reading) => reading.areaId),
		);
		return floors.map(({ name, rooms, humidity }) => {
			const low = rooms[0].temperature;
			const high = rooms[rooms.length - 1].temperature;
			return html`
				<span class="name">${name}</span>
				<span class="bar">
					<i class="comfort" style="left: ${at(comfort_min).toFixed(1)}%; right: ${(100 - at(comfort_max)).toFixed(1)}%"></i>
					<i class="range" style="--_low: ${at(low).toFixed(1)}%; --_high: ${at(high).toFixed(1)}%"></i>
					${rooms.map((room) => html`<i class=${stuffy.has(room.areaId) ? "dot stuffy" : "dot"} style="left: ${at(room.temperature).toFixed(1)}%"></i>`)}
				</span>
				<b>${degreeRange(low, high)}</b>
				<span class="humidity">${humidity === undefined ? nothing : `${Math.round(humidity)} %`}</span>
			`;
		});
	}

	private _renderAir(
		hass: HomeAssistant,
		name: string,
		sensors: readonly RoomSensor[],
		limit: number,
	): TemplateResult | typeof nothing {
		const [highest] = readings(hass, sensors);
		if (!highest) return nothing;
		const end = Date.now();
		const points = [
			...highestOverTime(
				sensors.map((sensor) => this._history?.[sensor.entityId] ?? []),
			),
			{ time: end, value: highest.value },
		];
		const unit = hass.states[highest.entityId].attributes.unit_of_measurement;
		return html`<div>
			<div class="head">
				<span class="name">${name}</span>
				<b class=${highest.value >= limit ? "over" : ""}>${decimal(highest.value, 0, languageOf(hass))} <small>${unit}</small></b>
			</div>
			${limitChart(points, { start: end - CHART_MS, end, limit })}
			<div class="room">${hass.areas?.[highest.areaId]?.name}</div>
		</div>`;
	}

	static override styles = [
		limitChartStyles,
		css`
			:host {
				display: block;
				height: 100%;
			}
			ha-card {
				display: flex;
				flex-direction: column;
				justify-content: space-between;
				box-sizing: border-box;
				height: 100%;
				padding: 6px var(--ha-space-4, 16px);
				overflow: hidden;
				color: var(--primary-text-color);
				font-size: var(--ha-font-size-m, 14px);
				font-variant-numeric: tabular-nums;
				white-space: nowrap;
				-webkit-tap-highlight-color: transparent;
			}
			ha-card[role="button"] {
				cursor: pointer;
			}
			ha-card:focus-visible {
				outline: 2px solid var(--accent-color, var(--primary-color));
				outline-offset: 2px;
			}
			.name {
				font-weight: var(--ha-font-weight-medium, 500);
				overflow: hidden;
				text-overflow: ellipsis;
			}
			b {
				font-weight: var(--ha-font-weight-bold, 600);
				text-align: right;
			}
			.floors {
				display: grid;
				grid-template-columns: auto minmax(0, 1fr) auto auto;
				grid-auto-rows: 26px;
				align-items: center;
				column-gap: var(--ha-space-3, 12px);
			}
			.humidity {
				text-align: right;
				font-size: 13px;
				color: var(--secondary-text-color);
			}
			.bar {
				position: relative;
				height: 10px;
				border-radius: 5px;
				background: ${NEUTRAL_TRACK};
			}
			.bar i {
				position: absolute;
				top: 0;
				bottom: 0;
			}
			.comfort {
				background: var(--success-color, #34c759);
				opacity: 0.4;
			}
			/* Reaches 5 px past the outer rooms, so their dots sit inside its round ends */
			.range {
				left: calc(var(--_low) - 5px);
				right: calc(100% - var(--_high) - 5px);
				border-radius: 5px;
				background: var(--accent-color);
				opacity: 0.55;
			}
			.bar .dot {
				top: 50%;
				bottom: auto;
				width: 6px;
				height: 6px;
				transform: translate(-50%, -50%);
				border-radius: 50%;
				background: var(--primary-text-color);
			}
			.bar .stuffy {
				z-index: 1;
				width: 10px;
				height: 10px;
				background: var(--warning-color, #ff9500);
				box-shadow: 0 0 0 2px var(--card-background-color, #fff);
			}
			.air {
				display: grid;
				grid-auto-flow: column;
				grid-auto-columns: minmax(0, 1fr);
				gap: 18px;
				margin-top: var(--ha-space-1, 4px);
				padding-top: 6px;
				border-top: 1px solid ${HAIRLINE};
			}
			.head {
				display: flex;
				justify-content: space-between;
				align-items: baseline;
				gap: var(--ha-space-1, 4px);
				margin-bottom: var(--ha-space-1, 4px);
				line-height: 18px;
			}
			.head .name {
				font-size: 13px;
			}
			.head small {
				font-size: 11px;
				font-weight: var(--ha-font-weight-normal, 400);
				color: var(--secondary-text-color);
			}
			.head .over,
			.head .over small {
				color: var(--warning-color, #ff9500);
			}
			.room {
				margin-top: 2px;
				font-size: 11px;
				line-height: 14px;
				color: var(--secondary-text-color);
				overflow: hidden;
				text-overflow: ellipsis;
			}
		`,
	];
}

registerCard("house-climate-card", HouseClimateCard, {
	documentation: "house-climate",
	name: "Raumklima",
	description:
		"Temperatur und Luftfeuchte je Stockwerk, dazu CO₂ und Feinstaub der letzten 24 Stunden",
	preview: true,
});
