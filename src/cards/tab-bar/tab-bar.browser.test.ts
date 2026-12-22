import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeAssistant } from "../../ha/types";
import "./tab-bar";
import type { FloatingTabBar } from "./tab-bar";

// An example dashboard's tab bar.
const TABS = [
	{
		path: "home",
		icon: "mdi:home-outline",
		active_icon: "mdi:home",
		label: "Home",
	},
	{
		path: "raeume",
		icon: "mdi:door",
		active_icon: "mdi:door-open",
		label: "Räume",
	},
	{ path: "wetter", icon: "mdi:weather-partly-cloudy", label: "Wetter" },
	{ path: "klima", icon: "mdi:weather-windy", label: "Klima" },
	{ path: "haus", icon: "mdi:tune-variant", label: "Haus" },
];

function mockHass(lightState: string): HomeAssistant {
	return {
		states: {
			"light.wohnzimmer": {
				entity_id: "light.wohnzimmer",
				state: lightState,
				attributes: {},
				last_changed: "2026-11-21T10:00:00Z",
				last_updated: "2026-11-21T10:00:00Z",
			},
		},
	};
}

function navigateTo(path: string): void {
	history.pushState(null, "", path);
	window.dispatchEvent(new CustomEvent("location-changed"));
}

function activeTab(card: FloatingTabBar): HTMLElement | null | undefined {
	return card.shadowRoot?.querySelector<HTMLElement>("[aria-current='page']");
}

function tabNamed(card: FloatingTabBar, label: string): HTMLElement {
	const tab = card.shadowRoot?.querySelector<HTMLElement>(
		`button[aria-label='${label}']`,
	);
	if (!tab) throw new Error(`No tab labelled ${label}`);
	return tab;
}

async function mountCard(
	config: Record<string, unknown> = {},
): Promise<FloatingTabBar> {
	const card = document.createElement("floating-tab-bar") as FloatingTabBar;
	card.setConfig({ type: "custom:floating-tab-bar", tabs: TABS, ...config });
	card.hass = mockHass("off");
	document.body.append(card);
	await card.updateComplete;
	return card;
}

describe("floating-tab-bar", () => {
	let card: FloatingTabBar;
	const startPath = location.pathname;

	beforeEach(() => history.replaceState(null, "", "/lovelace/raeume"));
	afterEach(() => {
		card?.remove();
		sessionStorage.clear();
		history.replaceState(null, "", startPath);
	});

	it("marks the tab of the current view as active, with its active icon", async () => {
		card = await mountCard();
		expect(activeTab(card)?.getAttribute("aria-label")).toBe("Räume");
		expect(
			activeTab(card)?.querySelector("ha-icon")?.getAttribute("icon"),
		).toBe("mdi:door-open");
		expect(
			card.shadowRoot?.querySelectorAll("[aria-current='page']"),
		).toHaveLength(1);
	});

	it("follows navigation and highlights the parent tab on a subpage", async () => {
		card = await mountCard({ parent_tab: "raeume" });
		navigateTo("/lovelace/klima");
		await card.updateComplete;
		expect(activeTab(card)?.getAttribute("aria-label")).toBe("Klima");

		navigateTo("/lovelace/wohnzimmer");
		await card.updateComplete;
		expect(activeTab(card)?.getAttribute("aria-label")).toBe("Räume");
	});

	it("navigates through HA's hass-action event when a tab is tapped", async () => {
		card = await mountCard();
		const actions: CustomEvent[] = [];
		const listener = (event: Event) => actions.push(event as CustomEvent);
		document.addEventListener("hass-action", listener);

		tabNamed(card, "Wetter").click();
		tabNamed(card, "Räume").click(); // already there: no navigation

		document.removeEventListener("hass-action", listener);
		expect(actions).toHaveLength(1);
		expect(actions[0].detail).toEqual({
			action: "tap",
			config: {
				tap_action: {
					action: "navigate",
					navigation_path: "/lovelace/wetter",
				},
			},
		});
	});

	it("keeps its space at the bottom, and takes none at the top right", async () => {
		card = await mountCard();
		const bar = () =>
			card.shadowRoot?.querySelector("nav")?.getBoundingClientRect() as DOMRect;
		expect(card.getBoundingClientRect().height).toBe(56);
		expect(window.innerHeight - bar().bottom).toBeCloseTo(22, 0);

		card.setConfig({
			type: "custom:floating-tab-bar",
			tabs: TABS,
			position: "top-right",
		});
		await card.updateComplete;
		expect(card.getBoundingClientRect().height).toBe(0);
		expect(bar().top).toBeCloseTo(28, 0);
		expect(document.documentElement.clientWidth - bar().right).toBeCloseTo(
			24,
			0,
		);
	});

	describe("Home, the first tab", () => {
		const START = "/wall-tablet/start";
		const startBar = {
			tabs: [
				{ path: "start", icon: "mdi:home", label: "Start" },
				{ path: "/lovelace/wetter", icon: "mdi:weather", label: "Wetter" },
			],
		};

		/** Open a page with its own bar, as HA does. */
		async function open(path: string, config = {}): Promise<void> {
			card?.remove();
			history.replaceState(null, "", path);
			card = await mountCard(config);
		}

		function tappedPath(label: string): string | undefined {
			let path: string | undefined;
			const listener = (event: Event) => {
				path = (event as CustomEvent).detail.config.tap_action.navigation_path;
			};
			document.addEventListener("hass-action", listener);
			tabNamed(card, label).click();
			document.removeEventListener("hass-action", listener);
			return path;
		}

		it("goes back to the start screen that was open last", async () => {
			await open(START, startBar);
			await open("/lovelace/wetter");
			expect(tappedPath("Home")).toBe(START);
			await open("/lovelace/wohnzimmer", { parent_tab: "home" });
			expect(activeTab(card)?.getAttribute("aria-label")).toBe("Home");
			expect(tappedPath("Home")).toBe(START);
			expect(tappedPath("Klima")).toBe("/lovelace/klima");
		});

		it("follows a bar that stays on the page or comes back to it", async () => {
			await open("/lovelace/wetter");
			navigateTo("/lovelace/home");
			navigateTo("/lovelace/wetter");
			expect(tappedPath("Home")).toBe("/lovelace/home");

			const zuhause = card;
			await open(START, startBar);
			card.remove();
			card = zuhause;
			history.replaceState(null, "", "/lovelace/home");
			document.body.append(card);
			navigateTo("/lovelace/klima");
			expect(tappedPath("Home")).toBe("/lovelace/home");
		});

		it("opens its own page while no start screen was open", async () => {
			await open("/lovelace/wetter");
			expect(tappedPath("Home")).toBe("/lovelace/home");
		});

		it("opens its own page without storage", async () => {
			const denied = () => {
				throw new DOMException("denied", "SecurityError");
			};
			const spies = [
				vi.spyOn(Storage.prototype, "getItem").mockImplementation(denied),
				vi.spyOn(Storage.prototype, "setItem").mockImplementation(denied),
			];
			await open(START, startBar);
			await open("/lovelace/wetter");
			expect(tappedPath("Home")).toBe("/lovelace/home");
			for (const spy of spies) spy.mockRestore();
		});
	});

	it("does not re-render when unrelated state changes", async () => {
		card = await mountCard();
		const render = vi.spyOn(card, "render" as keyof FloatingTabBar & "render");

		card.hass = mockHass("on");
		await card.updateComplete;
		expect(render).not.toHaveBeenCalled();

		// Dark mode (the bar has its own glass values) follows HA's theme without a re-render.
		card.hass = { ...mockHass("on"), themes: { darkMode: true } };
		await card.updateComplete;
		expect(card.hasAttribute("dark")).toBe(true);
		expect(render).not.toHaveBeenCalled();

		card.setConfig({
			type: "custom:floating-tab-bar",
			tabs: TABS,
			parent_tab: "haus",
		});
		await card.updateComplete;
		expect(render).toHaveBeenCalled();
	});
});
