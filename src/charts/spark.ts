import { css, html, nothing, svg, type TemplateResult } from "lit";

export interface SparkOptions {
	/** Mark the curve's high and low with small dots. */
	extremes: boolean;
	/** Space kept free at the bottom (for labels). */
	bottom: number;
	/** [index, mm/h] bars behind the curve while it rains. */
	rainBars: readonly [number, number][];
	/** Text under the curve at data indexes; the first is left-aligned, the last right-aligned. */
	labels?: readonly { index: number; text: string }[];
	/** The colour of a value: line, fill and dots take the colour of their height. */
	color: (value: number) => string;
	/** The height covers at least this span of values, so a calm stretch stays flat. */
	minSpan: number;
	/** Faint lines at round values (`guideValues`), each labelled with this text at its right end, inside the curve's box. */
	guideLabel?: (value: number) => string;
}

/** Inset of the curve from the box edges. */
const PAD = 3;
/** Top inset with guide lines, so the top label stays inside the box. */
const GUIDE_TOP = 6;
/** Width of one label character (9.5 px tabular figures) and the space between a guide line and its label. */
const LABEL_CHAR = 5.3;
const LABEL_GAP = 3;
/** Colour stops along the line's height. */
const LINE_STOPS = 8;
/** Steps of the fill's fade. */
const FILL_STOPS = 6;
/** The fill's opacity at the curve's top, in percent. */
const FILL_TOP = 28;
const GUIDE_STEPS = [1, 2, 5, 10, 20, 50, 100];
const MAX_GUIDES = 3;

let gradientCount = 0;

/** The values' low and high, widened around their middle to at least `minSpan`. */
export function curveRange(
	values: readonly number[],
	minSpan: number,
): { low: number; high: number } {
	const low = Math.min(...values);
	const high = Math.max(...values);
	if (high - low >= minSpan) return { low, high };
	const middle = (low + high) / 2;
	return { low: middle - minSpan / 2, high: middle + minSpan / 2 };
}

/** Up to three round values inside low…high, 1, 2, 5 or 10 apart (the smallest step that fits). */
export function guideValues(low: number, high: number): number[] {
	const step =
		GUIDE_STEPS.find(
			(candidate) =>
				Math.floor(high / candidate) - Math.ceil(low / candidate) + 1 <=
				MAX_GUIDES,
		) ?? GUIDE_STEPS[GUIDE_STEPS.length - 1];
	const values: number[] = [];
	for (let index = Math.ceil(low / step); index * step <= high; index++)
		values.push(index * step || 0);
	return values;
}

/**
 * The 24 h curve: a 1.8 px line coloured by height over a soft fill in the same colours, optional high/low
 * dots, a ringed "now" dot, rain bars behind it, optional guide lines at round values (the zero line dashed
 * in its own colour) labelled at their right end over the curve. The fill is a CSS gradient clipped to the curve; the line's gradient is an SVG gradient
 * with an id unique to this drawing, as HA's own graphs do.
 */
export function spark(
	values: readonly number[],
	width: number,
	height: number,
	options: SparkOptions,
): TemplateResult {
	const pad = PAD;
	const guided = options.guideLabel !== undefined;
	const top = guided ? GUIDE_TOP : pad;
	const right = width - pad;
	const range = curveRange(values, options.minSpan);
	const low = Math.min(...values);
	const high = Math.max(...values);
	const last = values.length - 1;
	const x = (index: number) =>
		pad + ((right - pad) * index) / Math.max(1, last);
	const plotHeight = height - top - pad - options.bottom;
	const y = (value: number) =>
		top +
		plotHeight * (1 - (value - range.low) / (range.high - range.low || 1));
	const valueAt = (py: number) =>
		range.low + (1 - (py - top) / plotHeight) * (range.high - range.low);
	const coords = values.map((value, index) => [x(index), y(value)] as const);
	const points = coords
		.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`)
		.join(" ");
	// Like an SVG gradient in object-bounding-box units, the fill fades from the curve's highest point.
	const fillTop = y(high);
	const clip = [
		`${x(0).toFixed(1)}px ${(height - fillTop).toFixed(1)}px`,
		...coords.map(
			([px, py]) => `${px.toFixed(1)}px ${(py - fillTop).toFixed(1)}px`,
		),
		`${x(last).toFixed(1)}px ${(height - fillTop).toFixed(1)}px`,
	].join(", ");
	const fillStops = Array.from({ length: FILL_STOPS + 1 }, (_, step) => {
		const share = step / FILL_STOPS;
		const value = Math.max(
			low,
			Math.min(high, valueAt(fillTop + (height - fillTop) * share)),
		);
		const percent = (FILL_TOP * (1 - share)).toFixed(1);
		return `color-mix(in srgb, ${options.color(value)} ${percent}%, transparent) ${(share * 100).toFixed(1)}%`;
	});
	const lineStops = Array.from({ length: LINE_STOPS }, (_, step) => {
		const share = step / (LINE_STOPS - 1);
		return svg`<stop offset=${share.toFixed(3)} stop-color=${options.color(high + (low - high) * share)}></stop>`;
	});
	const gradientId = `spark-line-${++gradientCount}`;
	const guides = options.guideLabel
		? guideValues(range.low, range.high).map((value) => ({
				value,
				text: options.guideLabel?.(value) ?? "",
			}))
		: [];
	const base = height - options.bottom;

	return html`<div class="spark" style="width: ${width}px; height: ${height}px">
		<div class="spark-fill" style="top: ${fillTop.toFixed(1)}px; background: linear-gradient(180deg, ${fillStops.join(", ")}); clip-path: polygon(${clip}); -webkit-clip-path: polygon(${clip})"></div>
		${svg`<svg viewBox="0 0 ${width} ${height}" width=${width} height=${height} aria-hidden="true">
			<defs>
				<linearGradient id=${gradientId} gradientUnits="userSpaceOnUse" x1="0" y1=${y(high).toFixed(1)} x2="0" y2=${y(low).toFixed(1)}>${lineStops}</linearGradient>
			</defs>
			${
				guided
					? guides.map(({ value, text }) => {
							const py = y(value).toFixed(1);
							const end = right - text.length * LABEL_CHAR - LABEL_GAP;
							return svg`<line class=${value === 0 ? "guide zero" : "guide"} x1=${pad} x2=${end.toFixed(1)} y1=${py} y2=${py} style=${value === 0 ? `stroke: ${options.color(0)}` : nothing}></line>`;
						})
					: null
			}
			${options.rainBars.map(([index, rate]) => {
				const barHeight = Math.min(base - 4, 5 + rate * 4);
				return svg`<rect class="rain-bar" x=${(x(index) - 3).toFixed(1)} y=${(base - barHeight).toFixed(1)} width="6" height=${barHeight.toFixed(1)} rx="1.5"></rect>`;
			})}
			<polyline class="line" points=${points} stroke="url(#${gradientId})"></polyline>
			${
				options.extremes
					? svg`<circle cx=${x(values.indexOf(high))} cy=${y(high)} r="2.2" fill=${options.color(high)}></circle><circle cx=${x(values.indexOf(low))} cy=${y(low)} r="2.2" fill=${options.color(low)}></circle>`
					: null
			}
			<circle class="now" cx=${x(last)} cy=${y(values[last])} r="3" fill=${options.color(values[last])}></circle>
			${guides.map(({ value, text }) => svg`<text class="label guide-label" x=${right} y=${y(value).toFixed(1)} dy="0.34em" text-anchor="end">${text}</text>`)}
			${
				options.labels?.map(({ index, text }) => {
					const anchor =
						index === 0 ? "start" : index === last ? "end" : "middle";
					return svg`<text class="label" x=${x(index)} y=${height - 2} text-anchor=${anchor}>${text}</text>`;
				}) ?? null
			}
		</svg>`}
	</div>`;
}

/**
 * Styles for `spark()`. The host sets `--_rain-bar`; the now dot's ring is the card's background, guide lines
 * and labels use the theme's secondary text colour.
 */
export const sparkStyles = css`
	.spark {
		position: relative;
		flex: none;
	}
	.spark svg {
		position: absolute;
		inset: 0;
		overflow: visible;
	}
	.spark-fill {
		position: absolute;
		inset: 0;
	}
	.spark .line {
		fill: none;
		stroke-width: 1.8;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.spark .now {
		stroke: var(--ha-card-background, var(--card-background-color, #fff));
		stroke-width: 1.5;
	}
	.spark .guide {
		stroke: var(--secondary-text-color);
		stroke-opacity: 0.25;
		stroke-width: 1;
	}
	.spark .guide.zero {
		stroke-opacity: 0.6;
		stroke-dasharray: 3 2;
	}
	/* Over the curve; an edge in the card's colour keeps a number readable where the curve crosses it */
	.spark .guide-label {
		paint-order: stroke;
		stroke: var(--card-background-color, #fff);
		stroke-width: 3px;
		stroke-linejoin: round;
	}
	.spark .rain-bar {
		fill: var(--_rain-bar, #30b3ff);
		opacity: 0.85;
	}
	.spark .label {
		font: 9.5px -apple-system, system-ui, sans-serif;
		fill: var(--secondary-text-color);
		font-variant-numeric: tabular-nums;
	}
`;
