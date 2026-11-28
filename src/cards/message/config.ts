import type { LovelaceCardConfig } from "../../ha/types";

/**
 * `message-card` config after defaults. The typed text goes to the script as one variable (`field`).
 *
 *   type: custom:message-card
 *   script: script.durchsage
 *   icon: mdi:message-text-outline
 *   button_icon: mdi:send
 */
export interface MessageConfig {
	/** The `script.*` entity that gets the text. */
	script: string;
	/** The text field's label. */
	label: string;
	/** Icon at the start of the text field. */
	icon?: string;
	/** The send button's text. */
	button: string;
	button_icon?: string;
	/** The script variable that carries the text. */
	field: string;
	/** Jinja template; while it renders false (or hasn't rendered yet), nothing can be sent. */
	enabled?: string;
}

export function normalizeConfig(config: LovelaceCardConfig): MessageConfig {
	const fail = (what: string) => new Error(`message-card: ${what}`);
	const { script } = config;
	if (typeof script !== "string" || !script.startsWith("script."))
		throw fail("`script` fehlt (ein script.*-Entity)");
	const text = (key: string): string | undefined => {
		const value = config[key];
		if (value === undefined) return undefined;
		if (typeof value !== "string") throw fail(`\`${key}\` muss Text sein`);
		return value || undefined;
	};
	if (config.field !== undefined && !text("field"))
		throw fail("`field` muss ein Variablenname sein");
	return {
		script,
		label: text("label") ?? "Nachricht",
		icon: text("icon"),
		button: text("button") ?? "Senden",
		button_icon: text("button_icon"),
		field: text("field") ?? "message",
		enabled: text("enabled"),
	};
}
