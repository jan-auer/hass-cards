import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type Mock,
	vi,
} from "vitest";
import { userEvent } from "vitest/browser";
import "./message";
import type { MessageCard } from "./message";

/** Stand-in for HA's text field (ha-input): a native input in a focus-delegating shadow root. */
class FakeField extends HTMLElement {
	readonly input = document.createElement("input");
	constructor() {
		super();
		this.attachShadow({ mode: "open", delegatesFocus: true }).append(
			this.input,
		);
	}
	get value(): string {
		return this.input.value;
	}
	set value(value: string) {
		this.input.value = value;
	}
}

class FakeButton extends HTMLElement {}

// HA defines its text field with the input_text row; the card asks the card helpers for one.
const createRowElement = vi.fn(() => {
	if (!customElements.get("ha-input"))
		customElements.define("ha-input", FakeField);
	if (!customElements.get("ha-button"))
		customElements.define("ha-button", FakeButton);
	return document.createElement("div");
});

let card: MessageCard;
let callService: Mock<
	(
		domain: string,
		service: string,
		data: Record<string, unknown>,
	) => Promise<unknown>
>;

beforeEach(() => {
	window.loadCardHelpers = async () => ({
		createCardElement: () => document.createElement("div"),
		createRowElement,
	});
	callService = vi.fn(async () => ({}));
});

afterEach(() => card?.remove());

async function mount(): Promise<FakeField> {
	card = document.createElement("message-card") as MessageCard;
	card.setConfig({
		type: "custom:message-card",
		script: "script.durchsage",
		label: "Nachricht",
		button: "Senden",
	});
	card.hass = { states: {}, callService };
	document.body.append(card);
	await vi.waitFor(() => {
		if (!card.shadowRoot?.querySelector("ha-input"))
			throw new Error("no field");
	});
	await card.updateComplete;
	return card.shadowRoot?.querySelector("ha-input") as FakeField;
}

function sendButton(): HTMLElement {
	return card.shadowRoot?.querySelector("ha-button") as HTMLElement;
}

async function type(field: FakeField, text: string): Promise<void> {
	field.input.focus();
	await userEvent.keyboard(text);
	await card.updateComplete;
}

describe("message-card", () => {
	it("shows HA's text field with the label and a send key", async () => {
		const field = await mount();
		expect(field.getAttribute("label")).toBe("Nachricht");
		expect(field.getAttribute("enterkeyhint")).toBe("send");
		expect(sendButton().textContent?.trim()).toBe("Senden");
	});

	it("hands the text to the script when the button is tapped, then clears and leaves the field", async () => {
		const field = await mount();
		await type(field, "Essen ist fertig");
		expect(sendButton().hasAttribute("disabled")).toBe(false);

		sendButton().click();
		await vi.waitFor(() => expect(field.value).toBe(""));

		expect(callService).toHaveBeenCalledTimes(1);
		expect(callService).toHaveBeenCalledWith("script", "turn_on", {
			entity_id: "script.durchsage",
			variables: { message: "Essen ist fertig" },
		});
		expect(field.shadowRoot?.activeElement).toBeNull();
		await card.updateComplete;
		expect(sendButton().hasAttribute("disabled")).toBe(true);
	});

	it("sends with the keyboard's enter key", async () => {
		const field = await mount();
		await type(field, "Hallo{Enter}");
		await vi.waitFor(() => expect(field.value).toBe(""));
		expect(callService).toHaveBeenCalledTimes(1);
		expect(callService).toHaveBeenCalledWith("script", "turn_on", {
			entity_id: "script.durchsage",
			variables: { message: "Hallo" },
		});
	});

	it("sends nothing while the field is empty or blank", async () => {
		const field = await mount();
		expect(sendButton().hasAttribute("disabled")).toBe(true);
		sendButton().click();
		await type(field, "   {Enter}");
		sendButton().click();
		await card.updateComplete;
		expect(callService).not.toHaveBeenCalled();
	});

	it("keeps the text when the script can't be started", async () => {
		callService.mockRejectedValueOnce(new Error("offline"));
		const field = await mount();
		await type(field, "Hallo");
		sendButton().click();
		await vi.waitFor(() => expect(callService).toHaveBeenCalledTimes(1));
		await vi.waitFor(() => expect(field.value).toBe("Hallo"));
	});
});
