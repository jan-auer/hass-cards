import { css, html, type TemplateResult } from "lit";

export interface ChartPoint {
	/** Epoch ms. */
	time: number;
	value: number;
}

export interface LimitChartOptions {
	/** The time span the width covers, epoch ms. */
	start: number;
	end: number;
	limit: number;
}

/** Drawing units; the chart stretches to its box. */
const WIDTH = 100;
const HEIGHT = 20;
/** Room for the line's stroke at the top and bottom. */
const INSET = 1;

let gradientCount = 0;

/** Line coordinates and the limit's height; the scale runs from the lowest value to the highest, or to the limit. */
export function limitChartGeometry(
	points: readonly ChartPoint[],
	{ start, end, limit }: LimitChartOptions,
): { line: [number, number][]; limitY: number } {
	const values = points.map((point) => point.value);
	const low = Math.min(...values, limit);
	const high = Math.max(...values, limit);
	const y = (value: number) =>
		HEIGHT - INSET - ((value - low) / (high - low || 1)) * (HEIGHT - 2 * INSET);
	return {
		line: points
			.filter(({ time }) => time >= start && time <= end)
			.map(({ time, value }) => [
				((time - start) / (end - start)) * WIDTH,
				y(value),
			]),
		limitY: y(limit),
	};
}

/** A quiet line with a dashed limit; only the part above the limit takes the warning colour. */
export function limitChart(
	points: readonly ChartPoint[],
	options: LimitChartOptions,
): TemplateResult {
	const { line, limitY } = limitChartGeometry(points, options);
	const gradientId = `limit-chart-${++gradientCount}`;
	const share = (limitY / HEIGHT).toFixed(3);
	return html`<svg class="limit-chart" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
		<defs>
			<linearGradient id=${gradientId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2=${HEIGHT}>
				<stop class="above" offset=${share}></stop>
				<stop class="below" offset=${share}></stop>
			</linearGradient>
		</defs>
		<line class="limit" x1="0" x2=${WIDTH} y1=${limitY.toFixed(2)} y2=${limitY.toFixed(2)}></line>
		<polyline points=${line.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ")} stroke="url(#${gradientId})"></polyline>
	</svg>`;
}

export const limitChartStyles = css`
	.limit-chart {
		display: block;
		width: 100%;
		height: ${HEIGHT}px;
		overflow: visible;
	}
	.limit-chart .above {
		stop-color: var(--warning-color, #ff9500);
	}
	.limit-chart .below {
		stop-color: var(--secondary-text-color);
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
	.limit-chart .limit {
		stroke: var(--warning-color, #ff9500);
		stroke-opacity: 0.6;
		stroke-dasharray: 3 3;
	}
`;
