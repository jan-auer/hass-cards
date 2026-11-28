/**
 * HA's temperature palette (frontend `card-features/common/temperature-palette.ts`): one colour per °C from
 * −6 to 42, blue → turquoise → green → yellow → orange → red. HA colours its own temperature forecast curve
 * with it; we use it for the weather curve and the forecast range bars.
 */
const STEPS = [
	"#249df2",
	"#239dec",
	"#239fec",
	"#23a3eb",
	"#23a6eb",
	"#23a9e9",
	"#22abe6",
	"#22aee4",
	"#22b1e0",
	"#21b1dd",
	"#23b6da",
	"#28b8d6",
	"#2abdd3",
	"#2fbfcf",
	"#34c4cc",
	"#36c6c9",
	"#43c9c0",
	"#59c9b3",
	"#6fc9a3",
	"#82c992",
	"#98c985",
	"#a8c977",
	"#b9c762",
	"#c7c74d",
	"#d1be31",
	"#dbb921",
	"#e6ba22",
	"#ecc123",
	"#ecba23",
	"#eeb424",
	"#ecaa23",
	"#eca023",
	"#ec9723",
	"#ec8f23",
	"#ec8523",
	"#ec7c23",
	"#ee7f24",
	"#e67122",
	"#df6321",
	"#df5b21",
	"#dd5421",
	"#db4c21",
	"#db4121",
	"#db3721",
	"#d62f20",
	"#cc301f",
	"#c22a1d",
	"#ca2d1e",
	"#c82c1d",
];
const COLDEST = -6;
const RGB = STEPS.map((hex) =>
	[1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)),
);

/** The palette colour for a temperature, blended between whole degrees and held at both ends. */
export function temperatureColor(celsius: number): string {
	const position = Math.max(0, Math.min(STEPS.length - 1, celsius - COLDEST));
	const below = Math.floor(position);
	const above = Math.min(below + 1, STEPS.length - 1);
	const share = position - below;
	return `#${RGB[below]
		.map((channel, index) =>
			Math.round(channel + (RGB[above][index] - channel) * share)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}
