import { useId } from "react";
import type { ProcessingSeries } from "../api";

interface Props {
    series: ProcessingSeries;
    title: string;
    xLabel: string;
    yLabel: string;
    scatter?: boolean;
    magnitude?: boolean;
}

function format(value: number) {
    return Math.abs(value) >= 1000
        ? value.toFixed(1)
        : Number(value.toPrecision(4)).toString();
}

export function TransformationPlot({
    series,
    title,
    xLabel,
    yLabel,
    scatter = false,
    magnitude = false,
}: Props) {
    const clip = useId().replace(/:/g, "");
    const width = 900,
        height = 260,
        left = 78,
        right = 18,
        top = 14,
        bottom = 48;
    const xMin = Math.min(...series.x),
        xMax = Math.max(...series.x);
    const yMin = Math.min(...series.y),
        yMax = Math.max(...series.y);
    const xSpan = xMax - xMin || 1;
    const padding = (yMax - yMin || 1) * 0.06;
    const low = yMin - padding,
        high = yMax + padding;
    const x = (value: number) =>
        left + ((value - xMin) / xSpan) * (width - left - right);
    const y = (value: number) =>
        top +
        ((magnitude ? value - low : high - value) / (high - low)) *
            (height - top - bottom);
    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={title}
            className="block w-full"
        >
            <defs>
                <clipPath id={clip}>
                    <rect
                        x={left}
                        y={top}
                        width={width - left - right}
                        height={height - top - bottom}
                    />
                </clipPath>
            </defs>
            {Array.from({ length: 5 }, (_, i) => {
                const xv = xMin + (xSpan * i) / 4;
                const yv = low + ((high - low) * i) / 4;
                return (
                    <g key={i}>
                        <line
                            x1={left}
                            x2={width - right}
                            y1={y(yv)}
                            y2={y(yv)}
                            className="stroke-chart-grid"
                        />
                        <text
                            x={left - 8}
                            y={y(yv) + 4}
                            textAnchor="end"
                            fontSize="12"
                        >
                            {format(yv)}
                        </text>
                        <text
                            x={x(xv)}
                            y={height - bottom + 20}
                            textAnchor="middle"
                            fontSize="12"
                        >
                            {format(xv)}
                        </text>
                    </g>
                );
            })}
            <g clipPath={`url(#${clip})`}>
                {scatter ? (
                    series.x.map((value, i) => (
                        <circle
                            key={i}
                            cx={x(value)}
                            cy={y(series.y[i])}
                            r="1.6"
                            className="fill-chart"
                            opacity="0.65"
                        />
                    ))
                ) : (
                    <polyline
                        points={series.x
                            .map((value, i) => `${x(value)},${y(series.y[i])}`)
                            .join(" ")}
                        fill="none"
                        className="stroke-chart"
                        strokeWidth="1.6"
                    />
                )}
            </g>
            <text
                x={(left + width - right) / 2}
                y={height - 4}
                textAnchor="middle"
                fontSize="12"
            >
                {xLabel}
            </text>
            <text
                transform={`translate(16 ${(top + height - bottom) / 2}) rotate(-90)`}
                textAnchor="middle"
                fontSize="12"
            >
                {yLabel}
            </text>
        </svg>
    );
}
