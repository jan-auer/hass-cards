import { resolveTabPath } from "./active-tab";
import type { TabConfig } from "./config";

/** Kept until the app restarts, so a start screen opened once by accident doesn't stick. */
const KEY = "floating-tab-bar-home";

/** Remember the bar's first tab, its Home, while that page is open. */
export function noteHome(tabs: readonly TabConfig[], currentPath: string) {
	const home = resolveTabPath(tabs[0].path, currentPath);
	if (home !== resolveTabPath(currentPath, currentPath)) return;
	try {
		sessionStorage.setItem(KEY, home);
	} catch {
		// Without storage, Home opens the bar's own first tab.
	}
}

/** The Home that was open last on this device, if any. */
export function lastHome(): string | undefined {
	try {
		return sessionStorage.getItem(KEY) ?? undefined;
	} catch {
		return undefined;
	}
}
