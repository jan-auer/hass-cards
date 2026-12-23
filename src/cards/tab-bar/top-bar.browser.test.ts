import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HomeAssistant } from "../../ha/types";
import "./tab-bar";
import type { FloatingTabBar } from "./tab-bar";

const TABS = [{ path: "home", icon: "mdi:home", label: "Home" }];

/** HA's page frame, reduced to what the top bar needs: one bar shared by all pages, and the page shown. */
function mountPageFrame(): ShadowRoot {
	const frame = document.createElement("div");
	const root = frame.attachShadow({ mode: "open" });
	root.innerHTML = `
    <style>
      .header { position: fixed; top: 0; width: 100%; background-color: rgb(255, 255, 255); }
      :host([scrolled]) .header { box-shadow: 0 2px 4px black; }
      .toolbar { box-sizing: border-box; height: var(--header-height); display: flex; align-items: center; border-bottom: 1px solid; font-size: 20px; }
      .main-title { margin-inline-start: 24px; }
      hui-view-container { display: block; padding-top: calc(var(--header-height) + var(--view-container-padding-top, 0px)); }
    </style>
    <div class="page">
      <div class="header"><div class="toolbar"></div></div>
      <hui-view-container></hui-view-container>
    </div>`;
	frame.style.setProperty("--header-height", "56px");
	document.body.append(frame);
	return root;
}

describe("Home Assistant's top bar", () => {
	let root: ShadowRoot;

	const find = (selector: string): HTMLElement => {
		const element = root.querySelector<HTMLElement>(selector);
		if (!element) throw new Error(`No ${selector}`);
		return element;
	};
	const look = (selector: string) => getComputedStyle(find(selector));

	/** Shows a page as HA does: the old one is taken out, the bar's content and the new page are put in. */
	function showPage(page: HTMLElement, kind: "subview" | "main view"): void {
		find(".toolbar").innerHTML = `
      ${kind === "subview" ? "<ha-icon-button-arrow-prev></ha-icon-button-arrow-prev>" : "<ha-menu-button></ha-menu-button>"}
      <div class="main-title">Wohnzimmer</div>
      <div class="action-items">Assist</div>`;
		find("hui-view-container").replaceChildren(page);
	}

	function pageWithBar(position: string, kioskMode: boolean) {
		const page = document.createElement("hui-view");
		const card = document.createElement("floating-tab-bar") as FloatingTabBar;
		card.setConfig({ type: "custom:floating-tab-bar", tabs: TABS, position });
		const setKioskMode = (enabled: boolean) => {
			card.hass = { states: {}, kioskMode: enabled } as HomeAssistant;
		};
		setKioskMode(kioskMode);
		page.attachShadow({ mode: "open" }).append(card);
		return { page, card, setKioskMode };
	}

	function expectUntouched(): void {
		expect(look(".header").display).toBe("block");
		expect(look(".header").backgroundColor).toBe("rgb(255, 255, 255)");
		expect(find(".header").getBoundingClientRect().height).toBeCloseTo(57, -1);
		expect(look(".main-title").fontSize).toBe("20px");
		expect(look(".action-items").display).toBe("block");
		expect(look("hui-view-container").paddingTop).toBe("56px");
	}

	beforeEach(() => {
		root = mountPageFrame();
	});

	afterEach(() => {
		document.body.replaceChildren();
	});

	it("is see-through on subviews, with a large title level with the tab bar", async () => {
		const { page, card } = pageWithBar("top-right", true);
		showPage(page, "subview");
		await card.updateComplete;

		expect(look(".header").backgroundColor).toBe("rgba(0, 0, 0, 0)");
		expect(look(".main-title").fontSize).toBe("30px");
		expect(look(".action-items").display).toBe("none");

		const middle = (element: Element | null | undefined) => {
			const { top, height } = (element as Element).getBoundingClientRect();
			return top + height / 2;
		};
		expect(middle(find(".main-title"))).toBeCloseTo(
			middle(card.shadowRoot?.querySelector("nav")),
			0,
		);
		// The page starts directly below the tab bar.
		expect(look("hui-view-container").paddingTop).toBe("84px");
	});

	it("gets its surface back behind the tab bar once a subview is scrolled", async () => {
		const { page, card } = pageWithBar("top-right", true);
		showPage(page, "subview");
		await card.updateComplete;
		root.host.toggleAttribute("scrolled", true);

		expect(look(".header").backgroundColor).toBe("rgb(255, 255, 255)");
		const tabBar = card.shadowRoot?.querySelector("nav") as HTMLElement;
		expect(find(".header").getBoundingClientRect().bottom).toBeGreaterThan(
			tabBar.getBoundingClientRect().bottom,
		);
		// The page itself doesn't move.
		expect(look("hui-view-container").paddingTop).toBe("84px");
	});

	it("keeps its buttons free outside kiosk mode, with the tab bar below it", async () => {
		const { page, card } = pageWithBar("top-right", false);
		showPage(page, "subview");
		await card.updateComplete;

		expect(look(".action-items").display).toBe("block");
		expect(look(".main-title").fontSize).toBe("20px");
		const tabBar = card.shadowRoot?.querySelector("nav") as HTMLElement;
		const { top, bottom } = tabBar.getBoundingClientRect();
		expect(top).toBeGreaterThan(find(".header").getBoundingClientRect().bottom);
		// The page starts directly below the tab bar, as in kiosk mode.
		expect(look("hui-view-container").paddingTop).toBe(`${bottom}px`);
	});

	it("is hidden on main views, without leaving a gap", () => {
		showPage(pageWithBar("top-right", true).page, "main view");
		expect(look(".header").display).toBe("none");
		expect(look("hui-view-container").paddingTop).toBe("0px");
	});

	it("stays as it is outside kiosk mode, and follows when kiosk mode is switched", () => {
		const { page, setKioskMode } = pageWithBar("top-right", false);
		showPage(page, "main view");
		expectUntouched();
		setKioskMode(true);
		expect(look(".header").display).toBe("none");
		setKioskMode(false);
		expectUntouched();
	});

	it("stays as it is while the dashboard is edited", () => {
		find(".page").classList.add("edit-mode");
		showPage(pageWithBar("top-right", true).page, "main view");
		expectUntouched();
	});

	it("stays as it is with the bar at the bottom", () => {
		showPage(pageWithBar("bottom", true).page, "subview");
		expectUntouched();
	});

	it("is back to normal on the next page, and adapts again on the way back", () => {
		const start = pageWithBar("top-right", true).page;
		showPage(start, "main view");
		showPage(pageWithBar("bottom", true).page, "subview");
		expectUntouched();
		showPage(start, "main view");
		expect(look(".header").display).toBe("none");
	});
});
