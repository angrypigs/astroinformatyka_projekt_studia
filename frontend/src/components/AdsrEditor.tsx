import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { SynthSettings } from "../audio/synth";

type Handle = "A" | "DS" | "R";
interface Props {
    settings: SynthSettings;
    onChange: (settings: SynthSettings) => void;
}
const snap = (value: number, max: number, step = 0.001) =>
    Number(
        Math.max(0, Math.min(max, Math.round(value / step) * step)).toFixed(3),
    );

export function AdsrEditor({ settings, onChange }: Props) {
    const [drag, setDrag] = useState<{
        handle: Handle;
        duration: number;
    } | null>(null);
    const { attack, decay, sustain, release } = settings;
    const width = 900,
        height = 260,
        left = 54,
        right = 32,
        top = 36,
        bottom = 45;
    const duration =
        drag?.duration ?? Math.max(attack + decay + release, 0.1) * 1.15;
    const x = (time: number) =>
        left + (time / duration) * (width - left - right);
    const y = (level: number) => top + (1 - level) * (height - top - bottom);
    const points = [
        [0, 0],
        [attack, 1],
        [attack + decay, sustain],
        [attack + decay + release, 0],
    ];
    const path = points
        .map(([time, level]) => `${x(time)},${y(level)}`)
        .join(" ");
    const handles: {
        id: Handle;
        time: number;
        level: number;
        label: string;
    }[] = [
        { id: "A", time: attack, level: 1, label: `Attack: ${attack} s` },
        {
            id: "DS",
            time: attack + decay,
            level: sustain,
            label: `Decay: ${decay} s, sustain: ${sustain}`,
        },
        {
            id: "R",
            time: attack + decay + release,
            level: 0,
            label: `Release: ${release} s`,
        },
    ];
    function update(handle: Handle, time: number, level: number) {
        const next = { ...settings };
        if (handle === "A") next.attack = snap(time, 2);
        if (handle === "DS") {
            next.decay = snap(time - attack, 2);
            next.sustain = snap(level, 1, 0.01);
        }
        if (handle === "R") next.release = snap(time - attack - decay, 4);
        onChange(next);
    }
    function move(event: PointerEvent<SVGGElement>) {
        if (!drag) return;
        const matrix = event.currentTarget.ownerSVGElement!.getScreenCTM();
        if (!matrix) return;
        const point = new DOMPoint(
            event.clientX,
            event.clientY,
        ).matrixTransform(matrix.inverse());
        update(
            drag.handle,
            ((point.x - left) / (width - left - right)) * drag.duration,
            1 - (point.y - top) / (height - top - bottom),
        );
    }
    function keyboard(
        event: KeyboardEvent<SVGGElement>,
        handle: (typeof handles)[number],
    ) {
        if (
            !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                event.key,
            )
        )
            return;
        event.preventDefault();
        event.stopPropagation();
        const timeStep = event.shiftKey ? 0.01 : 0.001;
        const time =
            handle.time +
            (event.key === "ArrowLeft"
                ? -timeStep
                : event.key === "ArrowRight"
                  ? timeStep
                  : 0);
        const level =
            handle.level +
            (event.key === "ArrowUp"
                ? 0.01
                : event.key === "ArrowDown"
                  ? -0.01
                  : 0);
        update(handle.id, time, level);
    }
    return (
        <section className="my-6" aria-label="Edytor ADSR">
            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="block w-full select-none"
                role="img"
                aria-label="Edytowalna obwiednia ADSR"
                style={{ touchAction: "none" }}
            >
                {[0, 0.5, 1].map((level) => (
                    <g key={level}>
                        <line
                            x1={left}
                            x2={width - right}
                            y1={y(level)}
                            y2={y(level)}
                            className="stroke-chart-grid"
                            opacity=".4"
                        />
                        <text
                            x={left - 12}
                            y={y(level) + 4}
                            textAnchor="end"
                            fontSize="12"
                        >
                            {level}
                        </text>
                    </g>
                ))}
                {Array.from({ length: 5 }, (_, i) => (
                    <text
                        key={i}
                        x={x((duration * i) / 4)}
                        y={height - bottom + 24}
                        textAnchor="middle"
                        fontSize="12"
                    >
                        {((duration * i) / 4).toFixed(duration < 0.1 ? 3 : 2)}
                    </text>
                ))}
                <text
                    x={width / 2}
                    y={height - 2}
                    textAnchor="middle"
                    fontSize="12"
                >
                    Czas A + D + R [s]
                </text>
                <text
                    transform={`translate(14 ${height / 2}) rotate(-90)`}
                    textAnchor="middle"
                    fontSize="12"
                >
                    Poziom obwiedni
                </text>
                <polygon points={path} className="fill-accent" opacity=".12" />
                <polyline
                    points={path}
                    fill="none"
                    className="stroke-chart"
                    strokeWidth="3"
                />
                {handles.map((handle) => (
                    <g
                        key={handle.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Edytuj ${handle.id}: ${handle.label}`}
                        data-adsr-handle={handle.id}
                        className="cursor-grab focus:outline-accent"
                        transform={`translate(${x(handle.time)} ${y(handle.level)})`}
                        onPointerDown={(event) => {
                            if (event.button !== 0) return;
                            event.preventDefault();
                            event.currentTarget.focus();
                            event.currentTarget.setPointerCapture(
                                event.pointerId,
                            );
                            setDrag({ handle: handle.id, duration });
                        }}
                        onPointerMove={move}
                        onPointerUp={() => setDrag(null)}
                        onPointerCancel={() => setDrag(null)}
                        onLostPointerCapture={() => setDrag(null)}
                        onKeyDown={(event) => keyboard(event, handle)}
                    >
                        <title>{handle.label}</title>
                        <circle r="15" fill="transparent" />
                        <circle
                            r="7"
                            className="fill-accent stroke-surface"
                            strokeWidth="2"
                        />
                        <text y="-14" textAnchor="middle" fontSize="12">
                            {handle.id === "DS" ? "D/S" : handle.id}
                        </text>
                    </g>
                ))}
            </svg>
        </section>
    );
}
