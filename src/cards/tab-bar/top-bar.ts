import { css, unsafeCSS } from "lit";

const MARK = "floating-tab-bar-top-right";

/**
 * All pages of a dashboard share HA's top bar, so these rules only match while a marked page is shown, and not
 * while it is edited. If HA's page structure changes, they match nothing and the top bar shows as usual.
 */
const topBarStyles = css`
  div:not(.edit-mode):has(> hui-view-container > .${unsafeCSS(MARK)}) {
    /* Subviews: see-through, with the back arrow and the title level with the tab bar (56 px high, 28 px from
       the top). The page starts directly below it. */
    &:has(ha-icon-button-arrow-prev) {
      --header-height: 84px;
      > .header {
        background: none;
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
        box-shadow: none;
      }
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
    }
    /* Other views have no back arrow to keep. */
    &:not(:has(ha-icon-button-arrow-prev)) {
      --header-height: 0px;
      > .header {
        display: none;
      }
    }
  }
`.styleSheet;

/** Makes room for the tab bar in HA's top bar while the card's page is shown. Returns how to undo it. */
export function adaptTopBar(card: Element): () => void {
	const view = findView(card);
	const frame = view?.getRootNode();
	if (!view || !(frame instanceof ShadowRoot) || !topBarStyles) return () => {};
	if (!frame.adoptedStyleSheets.includes(topBarStyles))
		frame.adoptedStyleSheets.push(topBarStyles);
	view.classList.add(MARK);
	return () => view.classList.remove(MARK);
}

function findView(card: Element): Element | undefined {
	let node: Node | null = card;
	while (node) {
		if (node instanceof Element && node.localName === "hui-view") return node;
		node = node instanceof ShadowRoot ? node.host : node.parentNode;
	}
	return undefined;
}
