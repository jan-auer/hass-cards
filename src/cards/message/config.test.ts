import { describe, expect, it } from "vitest";
import { normalizeConfig } from "./config";

const TYPE = "custom:message-card";

describe("normalizeConfig", () => {
	it("needs a script", () => {
		expect(() => normalizeConfig({ type: TYPE })).toThrow(/script/);
		expect(() => normalizeConfig({ type: TYPE, script: "" })).toThrow(/script/);
		expect(() =>
			normalizeConfig({ type: TYPE, script: "input_text.durchsage" }),
		).toThrow(/script/);
	});

	it("fills in the label, button and the script's field name", () => {
		expect(normalizeConfig({ type: TYPE, script: "script.durchsage" })).toEqual(
			{
				script: "script.durchsage",
				label: "Nachricht",
				icon: undefined,
				button: "Senden",
				button_icon: undefined,
				field: "message",
				enabled: undefined,
			},
		);
	});

	it("keeps what the user set", () => {
		expect(
			normalizeConfig({
				type: TYPE,
				script: "script.durchsage",
				label: "Text",
				icon: "mdi:message-text-outline",
				button: "Los",
				button_icon: "mdi:send",
				field: "text",
				enabled: "{{ is_state('input_boolean.durchsage', 'on') }}",
			}),
		).toEqual({
			script: "script.durchsage",
			label: "Text",
			icon: "mdi:message-text-outline",
			button: "Los",
			button_icon: "mdi:send",
			field: "text",
			enabled: "{{ is_state('input_boolean.durchsage', 'on') }}",
		});
	});

	it("rejects options that aren't text", () => {
		const base = { type: TYPE, script: "script.durchsage" };
		expect(() => normalizeConfig({ ...base, field: "" })).toThrow(/field/);
		expect(() => normalizeConfig({ ...base, field: 3 })).toThrow(/field/);
		expect(() => normalizeConfig({ ...base, label: ["a"] })).toThrow(/label/);
		expect(() => normalizeConfig({ ...base, button_icon: true })).toThrow(
			/button_icon/,
		);
		expect(() => normalizeConfig({ ...base, enabled: true })).toThrow(
			/enabled/,
		);
	});
});
