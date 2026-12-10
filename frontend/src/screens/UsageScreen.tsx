import type { CompositionControls } from "../hooks/useLiveSynth";
import { PIANO_KEYS } from "../audio/keyboard";
import { ScreenHeader } from "../components/ScreenHeader";
import { SliderControl } from "../components/SliderControl";
import { CompositionPlayer } from "../components/CompositionPlayer";

const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const noteName = (midi: number) =>
    `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

interface Props {
    composition: CompositionControls;
    octave: number;
    onOctaveChange: (octave: number) => void;
    activeNotes: Record<string, number>;
    onStop: () => void;
}

export function UsageScreen({
    composition,
    octave,
    onOctaveChange,
    activeNotes,
    onStop,
}: Props) {
    const base = (octave + 1) * 12;
    return (
        <>
            <ScreenHeader title="Piano / live" />
            <SliderControl
                label="Oktawa"
                ariaLabel="Oktawa pianina"
                value={octave}
                onChange={onOctaveChange}
                min={2}
                max={6}
                step={1}
                className="mb-4 max-w-xs"
            />
            <div
                className="relative h-44 w-full max-w-3xl select-none"
                role="group"
                aria-label="Klawiatura pianina"
            >
                {Array.from({ length: 17 }, (_, offset) => {
                    const whiteIndex = WHITE.indexOf(offset);
                    const black = whiteIndex === -1;
                    const leftWhite =
                        WHITE.filter((value) => value < offset).length - 1;
                    const midi = base + offset;
                    const pressed = Object.values(activeNotes).includes(midi);
                    return (
                        <div
                            key={midi}
                            role="img"
                            aria-label={`${noteName(midi)}: ${pressed ? "wciśnięty" : "puszczony"}`}
                            data-piano-note={midi}
                            data-active={pressed}
                            style={{
                                left: `${black ? (leftWhite + 1) * 10 - 3 : whiteIndex * 10}%`,
                                width: black ? "6%" : "10%",
                            }}
                            className={`absolute top-0 flex flex-col items-center justify-end rounded-b border border-control-border pb-3 ${black ? "z-10 h-28 text-surface" : "h-44 text-foreground"} ${pressed ? (black ? "bg-accent" : "bg-accent-soft") : black ? "bg-emphasis" : "bg-surface"}`}
                        >
                            <span className="text-xs">{noteName(midi)}</span>
                            <span className="font-semibold">
                                {PIANO_KEYS[offset][1]}
                            </span>
                        </div>
                    );
                })}
            </div>
            <button className="mt-3 rounded border px-3 py-1" onClick={onStop}>
                Stop wszystkich nut (Esc)
            </button>
            <CompositionPlayer playback={composition} />
        </>
    );
}
