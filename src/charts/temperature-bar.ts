import { css, html, type TemplateResult } from "lit";
import { NEUTRAL_TRACK } from "../ha/theme";

/** The coloured part of a `.bar`, from `left` to `right` (CSS lengths from either end), blending through `colors`. */
export function temperatureBar(
	left: string,
	right: string,
	colors: readonly string[],
): TemplateResult {
	return html`<b style="left: ${left}; right: ${right}; background: linear-gradient(90deg, ${colors.join(", ")})"></b>`;
}

/** A thin `.bar` with its quiet track, and a `.dot` for one temperature on it. */
export const temperatureBarStyles = css`
	.bar {
		position: relative;
		height: 5px;
		border-radius: 3px;
		background: ${NEUTRAL_TRACK};
	}
	.bar b {
		position: absolute;
		top: 0;
		bottom: 0;
		border-radius: 3px;
	}
	.dot {
		position: absolute;
		top: 50%;
		width: 9px;
		height: 9px;
		margin: -4.5px 0 0 -4.5px;
		border-radius: 50%;
		background: var(--primary-text-color);
		box-shadow: 0 0 0 2px var(--ha-card-background, var(--card-background-color, #fff));
	}
`;
