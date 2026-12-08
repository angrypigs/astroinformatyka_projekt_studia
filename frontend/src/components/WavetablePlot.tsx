import type { Wavetable } from "../api";

export function WavetablePlot({ wavetable }: { wavetable: Wavetable }) {
    const width = 900,
        height = 220;
    const left = 48,
        right = 16,
        top = 12,
        bottom = 32;
    const x = (phase: number) => left + phase * (width - left - right);
    const y = (sample: number) =>
        top + ((1 - sample) / 2) * (height - top - bottom);
    const points = wavetable.samples
        .map((sample, i) => `${x(wavetable.phase[i])},${y(sample)}`)
        .join(" ");
    return (
        <figure className="my-6 max-w-5xl">
            <figcaption>
                {wavetable.id} · P = {wavetable.period_days.toFixed(5)} d
            </figcaption>
            <svg
                viewBox={`0 0 ${width} ${height}`}
                role="img"
                aria-label={`Wavetable ${wavetable.id}, jeden cykl`}
                className="block w-full"
            >
                {[-1, 0, 1].map((value) => (
                    <g key={value}>
                        <line
                            x1={left}
                            x2={width - right}
                            y1={y(value)}
                            y2={y(value)}
                            className="stroke-chart-grid"
                        />
                        <text
                            x={left - 8}
                            y={y(value) + 4}
                            textAnchor="end"
                            fontSize="12"
                        >
                            {value}
                        </text>
                    </g>
                ))}
                {[0, 0.25, 0.5, 0.75, 1].map((value) => (
                    <text
                        key={value}
                        x={x(value)}
                        y={height - 14}
                        textAnchor="middle"
                        fontSize="12"
                    >
                        {value}
                    </text>
                ))}
                <polyline
                    points={points}
                    fill="none"
                    className="stroke-chart"
                    strokeWidth="1.8"
                />
                <text
                    x={width / 2}
                    y={height - 1}
                    textAnchor="middle"
                    fontSize="12"
                >
                    Faza
                </text>
            </svg>
        </figure>
    );
}
