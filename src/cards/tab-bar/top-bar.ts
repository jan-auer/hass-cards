import { css, unsafeCSS } from "lit";

const MARK = "floating-tab-bar-top-right";
const KIOSK_MARK = "floating-tab-bar-kiosk";

/**
 * All pages of a dashboard share HA's top bar, so these rules only match while a marked page is shown, and not
 * while it is edited. If HA's page structure changes, they match nothing and the top bar shows as usual.
 */
const topBarStyles = css`
  /* Subviews in kiosk mode: the back arrow and the title are level with the tab bar (56 px high, 28 px from
     the top). The page starts directly below it. */
  div:not(.edit-mode):has(> hui-view-container > .${unsafeCSS(KIOSK_MARK)}):has(ha-icon-button-arrow-prev) {
    --header-height: 84px;
    .toolbar {
      border-bottom: none;
      padding-top: 28px;
    }
    .main-title {
      margin-inline-start: 4px;
      font-size: 30px;
      font-weight: 650;
      letter-spacing: -0.02em;
    }
    .action-items {
      display: none;
    }
    /* See-through at the top of the page. Once it is scrolled, HA's own surface keeps the bar readable; it
       reaches a little below the tab bar. */
    :host(:not([scrolled])) & > .header {
      background: none;
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
    }
    :host([scrolled]) & > .header {
      padding-bottom: 12px;
    }
  }
  /* Other views in kiosk mode have no back arrow to keep. */
  div:not(.edit-mode):has(> hui-view-container > .${unsafeCSS(KIOSK_MARK)}):not(:has(ha-icon-button-arrow-prev)) {
    --header-height: 0px;
    > .header {
      display: none;
    }
  }
  /* Outside kiosk mode the tab bar sits below HA's top bar, so subviews start lower by the same amount. */
  div:not(.edit-mode):has(> hui-view-container > .${unsafeCSS(MARK)}:not(.${unsafeCSS(KIOSK_MARK)})):has(ha-icon-button-arrow-prev) {
    --view-container-padding-top: 84px;
  }
`.styleSheet;

/** Fits HA's top bar and a tab bar at the top right together while the card's page is shown. Returns how to undo it. */
export function adaptTopBar(
	card: Element,
	mode: "kiosk" | "window",
): () => void {
	const view = findView(card);
	const frame = view?.getRootNode();
	if (!view || !(frame instanceof ShadowRoot) || !topBarStyles) return () => {};
	if (!frame.adoptedStyleSheets.includes(topBarStyles))
		frame.adoptedStyleSheets.push(topBarStyles);
	view.classList.add(MARK);
	view.classList.toggle(KIOSK_MARK, mode === "kiosk");
	return () => view.classList.remove(MARK, KIOSK_MARK);
}

function findView(card: Element): Element | undefined {
	let node: Node | null = card;
	while (node) {
		if (node instanceof Element && node.localName === "hui-view") return node;
		node = node instanceof ShadowRoot ? node.host : node.parentNode;
	}
	return undefined;
}
