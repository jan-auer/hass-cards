import { css, html, LitElement, nothing } from "lit";
import { registerCard } from "../../ha/register";
import { resultAsBoolean, TemplateSubscriptions } from "../../ha/templates";
import type {
	CardHelpers,
	HomeAssistant,
	LovelaceCardConfig,
} from "../../ha/types";
import { type MessageConfig, normalizeConfig } from "./config";

/** The documented `hass.callService` (not yet in our shared `HomeAssistant` type). */
type ServiceHass = HomeAssistant & {
	callService(
		domain: string,
		service: string,
		data: Record<string, unknown>,
	): Promise<unknown>;
};

/**
 * FRAGILE: HA's internal text field, the one its input_text row uses (frontend 20261028.8:
 * src/components/input/ha-input.ts, used by src/panels/lovelace/entity-rows/hui-input-text-entity-row.ts).
 * It loads with that row, not with the dashboard, so creating the row through the card helpers defines it.
 * If the field turns into "Textfeld nicht verfügbar" after an HA update, check those files for a new name.
 * `ha-button` loads with every dashboard (ha-panel-lovelace imports it).
 */
const FIELD = "ha-input";

async function loadField(): Promise<boolean> {
	const helpers: (CardHelpers & RowHelpers) | undefined =
		await window.loadCardHelpers?.();
	helpers?.createRowElement?.({ entity: "input_text.message_card" });
	await Promise.race([
		customElements.whenDefined(FIELD),
		new Promise((resolve) => setTimeout(resolve, 10_000)),
	]);
	return customElements.get(FIELD) !== undefined;
}

/** `createRowElement` from the documented card helpers (not yet in our shared `CardHelpers` type). */
type RowHelpers = {
	createRowElement?(config: Record<string, unknown>): HTMLElement;
};

/** The field's host is HA's; the focused native input sits in its shadow roots. */
function blurWithin(element: Element): void {
	let focused: Element = element;
	while (focused.shadowRoot?.activeElement)
		focused = focused.shadowRoot.activeElement;
	(focused as HTMLElement).blur();
}

/**
 * A text field and a send button that hand the typed text straight to a script (`script.turn_on` with the
 * text as a variable), so no input_text helper has to save it first. Usage example in config.ts.
 */
export class MessageCard extends LitElement {
	static override properties = {
		_config: { state: true },
		_field: { state: true },
		_empty: { state: true },
		_enabledResult: { state: true },
	};
	declare _config?: MessageConfig;
	declare _field: "loading" | "ready" | "missing";
	declare _empty: boolean;
	/** The `enabled` template's last result read as a condition; false until it first renders. */
	declare _enabledResult: boolean;
	private _hass?: ServiceHass;
	private readonly _templates = new TemplateSubscriptions(
		"message-card",
		(_key, result) => {
			this._enabledResult = resultAsBoolean(result);
		},
	);

	constructor() {
		super();
		this._field = "loading";
		this._empty = true;
		this._enabledResult = false;
	}

	set hass(hass: ServiceHass | undefined) {
		const previous = this._hass;
		this._hass = hass;
		if (previous?.connection !== hass?.connection) this._syncTemplate();
	}

	get hass(): ServiceHass | undefined {
		return this._hass;
	}

	/** Sending is allowed unless an `enabled` template is set and doesn't render true. */
	private get _allowed(): boolean {
		return !this._config?.enabled || this._enabledResult;
	}

	private _syncTemplate(): void {
		const config = this._config;
		if (!config || !this.isConnected) return;
		this._templates.sync(
			this._hass?.connection,
			{ enabled: config.enabled },
			{},
		);
	}

	static getStubConfig(hass?: HomeAssistant): Partial<LovelaceCardConfig> {
		const script = Object.keys(hass?.states ?? {}).find((id) =>
			id.startsWith("script."),
		);
		return { script: script ?? "script.durchsage" };
	}

	setConfig(config: LovelaceCardConfig): void {
		this._config = normalizeConfig(config);
		this._syncTemplate();
	}

	getCardSize(): number {
		return 2;
	}

	override connectedCallback(): void {
		super.connectedCallback();
		if (customElements.get(FIELD)) this._field = "ready";
		else
			loadField().then((ready) => {
				this._field = ready ? "ready" : "missing";
			});
		this._syncTemplate();
	}

	override disconnectedCallback(): void {
		super.disconnectedCallback();
		this._templates.clear();
	}

	override render() {
		const config = this._config;
		if (!config) return nothing;
		if (this._field !== "ready")
			return this._field === "missing"
				? html`<p>Textfeld nicht verfügbar</p>`
				: nothing;
		return html`
			<ha-input
				label=${config.label}
				enterkeyhint="send"
				@input=${this._onInput}
				@keydown=${this._onKeyDown}
				@focusin=${this._revealAboveKeyboard}
			>
				${config.icon ? html`<ha-icon slot="start" icon=${config.icon}></ha-icon>` : nothing}
			</ha-input>
			<ha-button ?disabled=${this._empty || !this._allowed} @click=${this._send}>
				${config.button_icon ? html`<ha-icon slot="start" icon=${config.button_icon}></ha-icon>` : nothing}
				${config.button}
			</ha-button>
		`;
	}

	private get _input(): (HTMLElement & { value?: string }) | null {
		return this.renderRoot.querySelector(FIELD);
	}

	private _onInput(): void {
		this._empty = !this._input?.value?.trim();
	}

	private _onKeyDown(event: KeyboardEvent): void {
		if (event.key !== "Enter" || event.isComposing) return;
		event.preventDefault();
		this._send();
	}

	private async _send(): Promise<void> {
		const input = this._input;
		const text = input?.value?.trim();
		if (!input || !text || !this._config || !this.hass || !this._allowed)
			return;
		const { script, field } = this._config;
		// Clear at once so a second tap can't send twice; put the text back if the script can't start.
		input.value = "";
		this._empty = true;
		blurWithin(input);
		try {
			await this.hass.callService("script", "turn_on", {
				entity_id: script,
				variables: { [field]: text },
			});
		} catch {
			// HA has already shown the error; keep the text for another try.
			input.value = text;
			this._empty = false;
		}
	}

	/** Best effort: once the phone keyboard has opened (the visual viewport shrinks), scroll the field into view. */
	private _revealAboveKeyboard(): void {
		const viewport = window.visualViewport;
		const input = this._input;
		if (!viewport || !input) return;
		const reveal = () => input.scrollIntoView({ block: "nearest" });
		viewport.addEventListener("resize", reveal, { once: true });
		input.addEventListener(
			"focusout",
			() => viewport.removeEventListener("resize", reveal),
			{ once: true },
		);
	}

	static override styles = css`
		:host {
			display: flex;
			flex-direction: column;
			align-items: flex-end;
			gap: var(--ha-space-2, 8px);
		}
		ha-input {
			align-self: stretch;
			--ha-input-padding-bottom: 0;
		}
		ha-input ha-icon {
			color: var(--ha-color-text-secondary, var(--secondary-text-color));
		}
		p {
			margin: 0;
			color: var(--secondary-text-color);
		}
	`;
}

registerCard("message-card", MessageCard, {
	documentation: "message",
	name: "Nachricht",
	description:
		"Textfeld mit Senden-Knopf, das den Text direkt an ein Skript gibt (z. B. eine Durchsage)",
});
