import { useEffect, useState } from "react";
import { COMPOSITIONS } from "../audio/compositions";
import type { CompositionControls } from "../hooks/useLiveSynth";
import { SliderControl } from "./SliderControl";

interface Props {
    playback: CompositionControls;
}

const timeLabel = (seconds: number) => {
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

export function CompositionPlayer({ playback }: Props) {
    const [selectedId, setSelectedId] = useState(COMPOSITIONS[0].id);
    const [position, setPosition] = useState(0);
    const composition = COMPOSITIONS.find((item) => item.id === selectedId)!;
    const playing = playback.status === "playing";
    const { getPosition } = playback;
    useEffect(() => {
        setPosition(getPosition());
        if (!playing) return;
        const timer = window.setInterval(() => setPosition(getPosition()), 100);
        return () => window.clearInterval(timer);
    }, [playing, playback.position, getPosition]);

    const buttonClass = "rounded border px-3 py-1 disabled:opacity-50";
    return (
        <section
            className="mt-8 border-t border-divider pt-6"
            aria-labelledby="compositions-title"
        >
            <h3 id="compositions-title" className="mb-4 text-lg font-semibold">
                Kompozycje
            </h3>
            <div className="max-w-3xl">
                <label className="flex flex-col gap-2">
                    <span>Utwór</span>
                    <select
                        className="w-full rounded border px-3 py-2"
                        value={selectedId}
                        onChange={(event) => {
                            playback.stop();
                            setSelectedId(event.target.value);
                        }}
                    >
                        {COMPOSITIONS.map((item) => (
                            <option key={item.id} value={item.id}>
                                {item.title}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
            <div className="mt-4 max-w-3xl">
                <SliderControl
                    label="Pozycja utworu"
                    value={Math.round(position * 10) / 10}
                    min={0}
                    max={composition.duration}
                    step={0.1}
                    unit=" s"
                    onChange={(value) => {
                        setPosition(value);
                        playback.seek(composition, 1, value);
                    }}
                />
                <p role="status" className="mt-3 min-h-6 text-sm">
                    {playing
                        ? "Odtwarzanie na żywo"
                        : playback.status === "paused"
                          ? "Pauza"
                          : "Zatrzymano"}
                    {" · "}
                    {timeLabel(position)} / {timeLabel(composition.duration)}
                </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
                <button
                    type="button"
                    className={buttonClass}
                    disabled={playing}
                    onClick={() =>
                        void playback.play(composition, 1, getPosition())
                    }
                >
                    Odtwórz utwór
                </button>
                <button
                    type="button"
                    className={buttonClass}
                    disabled={!playing}
                    onClick={playback.pause}
                >
                    Pauza
                </button>
                <button
                    type="button"
                    className={buttonClass}
                    onClick={playback.stop}
                >
                    Zatrzymaj utwór
                </button>
            </div>
        </section>
    );
}
