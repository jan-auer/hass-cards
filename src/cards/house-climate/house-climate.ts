import {
	css,
	html,
	LitElement,
	nothing,
	type PropertyValues,
	type TemplateResult,
} from "lit";
import { limitChart, limitChartStyles } from "../../charts/limit-chart";
import {
	temperatureBar,
	temperatureBarStyles,
} from "../../charts/temperature-bar";
import { fireHassAction } from "../../ha/actions";
import { entitiesChanged } from "../../ha/entities";
import { decimal, languageOf } from "../../ha/format";
import { registerCard } from "../../ha/register";
import { HAIRLINE, reflectDarkMode } from "../../ha/theme";
import type { HomeAssistant, LovelaceCardConfig } from "../../ha/types";
import { fetchHourly, type HourlyStat } from "../weather/history";
import { configForm, type HouseClimateConfig, normalizeConfig } from "./config";
import {
	COMFORT,
	degreeRange,
	highestOverTime,
	roomColor,
	roomColors,
	temperatureScale,
} from "./scale";
import {
	floorClimates,
	type HouseSensors,
	houseSensors,
	type RoomSensor,
	readings,
} from "./sensors";

const CO2_LIMIT = 1000;
const PM25_LIMIT = 15;
/** Percent. */
const GOOD_HUMIDITY = { min: 30, max: 60 };
/** Closer than this, a floor's rooms count as equal: a dot instead of a bar. */
const EQUAL_DEGREES = 0.3;
/** HA writes 5-minute statistics, so more often shows nothing new. */
const REFRESH_MS = 5 * 60_000;
const CHART_MS = 24 * 3_600_000;
const REGISTRIES = ["areas", "floors", "entities", "devices"] as const;

/**
 * The whole house's climate: per floor a bar in the forecast's colours from the coolest to the warmest room, between
 * ticks at the comfort range, with an orange dot for a room to air and the average humidity; below, the highest CO₂
 * and fine dust of the last 24 h against their limits.
 */
export class HouseClimateCard extends LitElement {
	static override properties = {
		_config: { state: true },
		_history: { state: true },
		hass: { attribute: false },
	};

	declare _config?: HouseClimateConfig;
	declare _history?: Record<string, HourlyStat[]>;
	declare hass?: HomeAssistant;

	private _sensors: HouseSensors = {
		temperature: [],
		humidity: [],
		co2: [],
		pm25: [],
	};
	/** The sensors whose history was requested last. */
	private _requested = "";
	private _timer?: ReturnType<typeof setInterval>;

	static getConfigForm() {
		return configForm;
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
		this._loadHistory();
		this._timer = setInterval(() => this._loadHistory(), REFRESH_MS);
	}

	override disconnectedCallback(): void {
		super.disconnectedCallback();
		clearInterval(this._timer);
	}

	/** `hass` changes on every state change in the house; only the rooms' sensors and the registries matter. */
	protected override shouldUpdate(changed: PropertyValues<this>): boolean {
		if (changed.size > 1 || !changed.has("hass")) return true;
		const previous = changed.get("hass") as HomeAssistant | undefined;
		const watched = Object.values(this._sensors).flat() as RoomSensor[];
		return (
			REGISTRIES.some((key) => previous?.[key] !== this.hass?.[key]) ||
			entitiesChanged(
				previous,
				this.hass,
				watched.map((sensor) => sensor.entityId),
			)
		);
	}

	protected override willUpdate(): void {
		reflectDarkMode(this, this.hass);
		if (this.hass && this._config)
			this._sensors = houseSensors(this.hass, this._config.exclude_areas);
	}

	/** Don't wait for the timer when there are other sensors: on the first update or after a change in HA. */
	protected override updated(): void {
		if (this._airSensors().join() !== this._requested) this._loadHistory();
	}

	private _airSensors(): string[] {
		const { co2, pm25 } = this._sensors;
		return [...co2, ...pm25].map((sensor) => sensor.entityId);
	}

	private _loadHistory(): void {
		const ids = this._airSensors();
		this._requested = ids.join();
		if (!this.hass || !ids.length) return;
		fetchHourly(this.hass, ids, "5minute")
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
		const pm25 = hass.localize?.("component.sensor.entity_component.pm25.name");
		const tappable = config.tap_action.action !== "none";
		return html`<ha-card
			role=${tappable ? "button" : nothing}
			tabindex=${tappable ? "0" : nothing}
			aria-label=${tappable ? "Raumklima" : nothing}
			@click=${this._tap}
			@keydown=${this._key}
		>
			<div class="floors">${this._renderFloors(hass)}</div>
			<div class="air">${this._renderAir(hass, "CO₂", this._sensors.co2, CO2_LIMIT)}${this._renderAir(hass, pm25 || "PM2,5", this._sensors.pm25, PM25_LIMIT)}</div>
		</ha-card>`;
	}

	private _renderFloors(hass: HomeAssistant): TemplateResult[] {
		const floors = floorClimates(hass, this._sensors);
		const at = temperatureScale(
			floors.flatMap((floor) => floor.rooms.map((room) => room.value)),
		);
		const stuffy = readings(hass, this._sensors.co2)
			.filter((reading) => reading.value >= CO2_LIMIT)
			.map((reading) => reading.area);
		return floors.map(({ name, rooms, humidities }) => {
			const high = rooms[0].value;
			const low = rooms[rooms.length - 1].value;
			const humidity =
				humidities.reduce((sum, value) => sum + value, 0) / humidities.length;
			const humidityLevel =
				humidity < GOOD_HUMIDITY.min
					? "dry"
					: humidity > GOOD_HUMIDITY.max
						? "humid"
						: "";
			return html`
				<span class="name">${name}</span>
				<span class="bar">
					${
						high - low < EQUAL_DEGREES
							? html`<i class="dot single" style="left: ${at(high)}%; background: ${roomColor(high)}"></i>`
							: temperatureBar(
									`max(0px, ${at(low)}% - 3px)`,
									`max(0px, ${100 - at(high)}% - 3px)`,
									roomColors(low, high),
								)
					}
					${[COMFORT.min, COMFORT.max].map((edge) => html`<i class="tick" style="left: ${at(edge)}%"></i>`)}
					${rooms.filter(({ area }) => stuffy.includes(area)).map(({ value }) => html`<i class="dot stuffy" style="left: ${at(value)}%"></i>`)}
				</span>
				<b>${degreeRange(low, high)}</b>
				<span class="humidity ${humidityLevel}">${humidities.length ? `${Math.round(humidity)} %` : nothing}</span>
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
		const start = end - CHART_MS;
		const rows = sensors.flatMap(
			(sensor) => this._history?.[sensor.entityId] ?? [],
		);
		const points = [
			...highestOverTime(rows).filter((point) => point.time >= start),
			{ time: end, value: highest.value },
		];
		const unit = hass.states[highest.entityId].attributes.unit_of_measurement;
		return html`<div>
			<div class="head">
				<span class="name">${name}</span>
				<b class=${highest.value >= limit ? "over" : ""}>${decimal(highest.value, 0, languageOf(hass))} <small>${unit}</small></b>
			</div>
			${limitChart(points, limit, start, end)}
			<div class="room">${highest.area.name}</div>
		</div>`;
	}

	static override styles = [
		limitChartStyles,
		temperatureBarStyles,
		css`
			:host {
				--_rain-text: #1e88e5;
				display: block;
				height: 100%;
			}
			:host([dark]) {
				--_rain-text: #4fb4ff;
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
			.dry,
			.humid {
				font-weight: var(--ha-font-weight-medium, 500);
				color: var(--warning-color, #ff9500);
			}
			.humid {
				color: var(--_rain-text);
			}
			.tick {
				position: absolute;
				top: -4px;
				bottom: -4px;
				width: 2px;
				margin-left: -1px;
				border-radius: 1px;
				background: var(--success-color, #34c759);
			}
			.single {
				box-shadow: none;
			}
			.stuffy {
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
			.air:empty {
				display: none;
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
