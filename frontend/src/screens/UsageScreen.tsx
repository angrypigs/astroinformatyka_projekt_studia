import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Wavetable } from "../api";
import {
    fourierTable,
    startVoice,
    outputBus,
    type SynthSettings,
} from "../audio/synth";
import { PIANO_KEYS, keyboardOffset } from "../audio/keyboard";

const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const noteName = (midi: number) =>
    `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
type Voice = ReturnType<typeof startVoice>;

interface Props {
    wavetable: Wavetable;
    settings: SynthSettings;
    octave: number;
    onOctaveChange: (octave: number) => void;
    active: boolean;
}

export function UsageScreen({
    wavetable,
    settings,
    octave,
    onOctaveChange,
    active: enabled,
}: Props) {
    const [active, setActive] = useState<Record<string, number>>({});
    const [error, setError] = useState<string | null>(null);
    const context = useRef<AudioContext | null>(null);
    const master = useRef<GainNode | null>(null);
    const voices = useRef(new Map<string, Voice>());
    const held = useRef(new Map<string, number>());
    const mounted = useRef(true);
    const table = useMemo(
        () => fourierTable(wavetable.samples),
        [wavetable.samples],
    );
    const base = (octave + 1) * 12;
    const latest = useRef({ settings, table, enabled });
    latest.current = { settings, table, enabled };
    const stopAll = useCallback(() => {
        held.current.clear();
        voices.current.forEach((voice) => voice.kill());
        voices.current.clear();
        if (context.current && master.current)
            master.current.gain.setTargetAtTime(
                0,
                context.current.currentTime,
                0.005,
            );
        setActive({});
    }, []);
    const noteOff = useCallback((id: string) => {
        if (!held.current.has(id) && !voices.current.has(id)) return;
        held.current.delete(id);
        voices.current.get(id)?.release();
        voices.current.delete(id);
        setActive(Object.fromEntries(held.current));
    }, []);
    const noteOn = useCallback(
        async (id: string, midi: number) => {
            if (
                !latest.current.enabled ||
                held.current.has(id) ||
                held.current.size >= 8
            )
                return;
            held.current.set(id, midi);
            setActive(Object.fromEntries(held.current));
            try {
                if (!context.current) {
                    context.current = new AudioContext({
                        latencyHint: "interactive",
                    });
                    master.current = outputBus(
                        context.current,
                        latest.current.settings.volume,
                    );
                }
                const ctx = context.current;
                if (ctx.state === "suspended") await ctx.resume();
                if (
                    !mounted.current ||
                    !latest.current.enabled ||
                    !held.current.has(id)
                )
                    return;
                const current = latest.current;
                master.current!.gain.setTargetAtTime(
                    current.settings.volume / 3,
                    ctx.currentTime,
                    0.01,
                );
                const voice = startVoice(
                    ctx,
                    master.current!,
                    current.table,
                    midi,
                    current.settings,
                );
                voices.current.set(id, voice);
                window.setTimeout(() => {
                    if (voices.current.get(id) === voice) noteOff(id);
                }, 30000);
                setError(null);
            } catch (cause) {
                noteOff(id);
                setError(
                    cause instanceof Error
                        ? cause.message
                        : "Nie udało się uruchomić audio",
                );
            }
        },
        [noteOff],
    );
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            held.current.clear();
            voices.current.forEach((voice) => voice.kill());
            voices.current.clear();
            void context.current?.close();
            context.current = null;
            master.current = null;
        };
    }, []);
    useEffect(() => {
        stopAll();
    }, [table, octave, stopAll]);
    useEffect(() => {
        if (!enabled) stopAll();
    }, [enabled, stopAll]);
    useEffect(() => {
        const down = (event: KeyboardEvent) => {
            if (
                !enabled ||
                event.repeat ||
                event.ctrlKey ||
                event.altKey ||
                event.metaKey ||
                event.isComposing
            )
                return;
            const target = event.target as HTMLElement | null;
            if (
                target?.closest(
                    'input,select,textarea,[contenteditable="true"]',
                )
            )
                return;
            const offset = keyboardOffset(event.code);
            if (offset === undefined) return;
            event.preventDefault();
            void noteOn(event.code, base + offset);
        };
        const up = (event: KeyboardEvent) => {
            if (keyboardOffset(event.code) !== undefined) noteOff(event.code);
        };
        const visibility = () => {
            if (document.hidden) stopAll();
        };
        window.addEventListener("keydown", down);
        window.addEventListener("keyup", up);
        window.addEventListener("blur", stopAll);
        document.addEventListener("visibilitychange", visibility);
        return () => {
            window.removeEventListener("keydown", down);
            window.removeEventListener("keyup", up);
            window.removeEventListener("blur", stopAll);
            document.removeEventListener("visibilitychange", visibility);
        };
    }, [base, enabled, noteOn, noteOff, stopAll]);
    return (
        <>
            <h2 className="mb-3 text-xl font-semibold">Piano / live</h2>
            <p className="mb-3 text-sm">
                Źródło: {wavetable.id} · unison: {settings.voices} ·
                rozstrojenie: {settings.detune} ct. Ustawienia brzmienia
                pochodzą z zakładki Synteza.
            </p>
            <label className="mb-4 flex max-w-xs flex-col gap-1">
                Oktawa: <output>{octave}</output>
                <input
                    aria-label="Oktawa pianina"
                    type="range"
                    min="2"
                    max="6"
                    step="1"
                    value={octave}
                    onChange={(event) =>
                        onOctaveChange(Number(event.target.value))
                    }
                />
            </label>
            <p className="mb-3 text-sm">
                Graj: Q 2 W 3 E R 5 T 6 Y 7 U I 9 O 0 P. Litery: białe klawisze;
                cyfry: półtony. Mysz / dotyk również działają. Puść klawisz, aby
                usłyszeć release.
            </p>
            {error && <p role="alert">{error}</p>}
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
                    const pressed = Object.values(active).includes(midi);
                    return (
                        <button
                            key={midi}
                            type="button"
                            aria-label={`Zagraj ${noteName(midi)}`}
                            aria-pressed={pressed}
                            style={{
                                left: `${black ? (leftWhite + 1) * 10 - 3 : whiteIndex * 10}%`,
                                width: black ? "6%" : "10%",
                                touchAction: "none",
                            }}
                            className={`absolute top-0 flex flex-col items-center justify-end rounded-b border border-control-border pb-3 ${black ? "z-10 h-28 text-surface" : "h-44 text-foreground"} ${pressed ? (black ? "bg-accent" : "bg-accent-soft") : black ? "bg-emphasis" : "bg-surface"}`}
                            onPointerDown={(event) => {
                                if (event.button !== 0) return;
                                event.preventDefault();
                                event.currentTarget.setPointerCapture(
                                    event.pointerId,
                                );
                                void noteOn(`pointer-${event.pointerId}`, midi);
                            }}
                            onPointerUp={(event) =>
                                noteOff(`pointer-${event.pointerId}`)
                            }
                            onPointerCancel={(event) =>
                                noteOff(`pointer-${event.pointerId}`)
                            }
                            onLostPointerCapture={(event) =>
                                noteOff(`pointer-${event.pointerId}`)
                            }
                            onKeyDown={(event) => {
                                if (
                                    event.code === "Space" ||
                                    event.code === "Enter"
                                ) {
                                    event.preventDefault();
                                    if (!event.repeat)
                                        void noteOn(`button-${midi}`, midi);
                                }
                            }}
                            onKeyUp={(event) => {
                                if (
                                    event.code === "Space" ||
                                    event.code === "Enter"
                                )
                                    noteOff(`button-${midi}`);
                            }}
                            onBlur={() => noteOff(`button-${midi}`)}
                        >
                            <span className="text-xs">{noteName(midi)}</span>
                            <span className="font-semibold">
                                {PIANO_KEYS[offset][1]}
                            </span>
                        </button>
                    );
                })}
            </div>
            <button className="mt-3 rounded border px-3 py-1" onClick={stopAll}>
                Stop wszystkich nut
            </button>
        </>
    );
}
