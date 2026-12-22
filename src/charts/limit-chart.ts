import { css, html, type TemplateResult } from "lit";

export interface ChartPoint {
	/** Epoch ms. */
	time: number;
	value: number;
}

/** Drawing units; the chart stretches to its box. */
const WIDTH = 100;
const HEIGHT = 20;
/** Room for the line's stroke at the top and bottom. */
const INSET = 1;

let gradientCount = 0;

/** A quiet line from `start` to `end` with a dashed limit; only the part above the limit takes the warning colour. */
export function limitChart(
	points: readonly ChartPoint[],
	limit: number,
	start: number,
	end: number,
): TemplateResult {
	const values = [limit, ...points.map((point) => point.value)];
	const low = Math.min(...values);
	const span = Math.max(...values) - low || 1;
	const x = (time: number) => ((time - start) / (end - start)) * WIDTH;
	const y = (value: number) =>
		HEIGHT - INSET - ((value - low) / span) * (HEIGHT - 2 * INSET);
	const line = points.map(
		({ time, value }) => `${x(time).toFixed(2)},${y(value).toFixed(2)}`,
	);
	const gradientId = `limit-chart-${++gradientCount}`;
	return html`<svg class="limit-chart" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
		<linearGradient id=${gradientId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2=${HEIGHT}>
			<stop offset=${y(limit) / HEIGHT} style="stop-color: var(--warning-color, #ff9500)"></stop>
			<stop offset=${y(limit) / HEIGHT} style="stop-color: var(--secondary-text-color)"></stop>
		</linearGradient>
		<line x2=${WIDTH} y1=${y(limit)} y2=${y(limit)}></line>
		<polyline points=${line.join(" ")} stroke="url(#${gradientId})"></polyline>
	</svg>`;
}

export const limitChartStyles = css`
	.limit-chart {
		display: block;
		width: 100%;
		height: ${HEIGHT}px;
		overflow: visible;
	}
	.limit-chart line,
	.limit-chart polyline {
		fill: none;
		vector-effect: non-scaling-stroke;
	}
	.limit-chart polyline {
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.limit-chart line {
		stroke: var(--warning-color, #ff9500);
		stroke-opacity: 0.6;
		stroke-dasharray: 3 3;
	}
`;
