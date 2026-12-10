import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    fourierTable,
    startVoice,
    outputBus,
    type SynthSettings,
} from "../audio/synth";
import { keyboardOffset } from "../audio/keyboard";
import type { Composition } from "../audio/compositions";
import { CompositionTransport } from "../audio/compositionTransport";

type Voice = ReturnType<typeof startVoice>;

export interface CompositionControls {
    status: "stopped" | "playing" | "paused";
    position: number;
    play: (
        score: Composition,
        tempo: number,
        position?: number,
    ) => Promise<void>;
    pause: () => void;
    stop: () => void;
    seek: (score: Composition, tempo: number, position: number) => void;
    getPosition: () => number;
}

export function useLiveSynth(
    samples: number[] | undefined,
    settings: SynthSettings,
    octave: number,
) {
    const [activeNotes, setActiveNotes] = useState<Record<string, number>>({});
    const [error, setError] = useState<string | null>(null);
    const table = useMemo(
        () => (samples ? fourierTable(samples) : null),
        [samples],
    );
    const context = useRef<AudioContext | null>(null);
    const master = useRef<GainNode | null>(null);
    const voices = useRef(new Map<string, Voice>());
    const held = useRef(new Map<string, { midi: number; token: symbol }>());
    const mounted = useRef(true);
    const transport = useRef<CompositionTransport | null>(null);
    const pendingPlay = useRef<symbol | null>(null);
    const [playback, setPlayback] = useState<{
        status: CompositionControls["status"];
        position: number;
    }>({ status: "stopped", position: 0 });
    const playbackRef = useRef(playback);
    const updatePlayback = useCallback((value: typeof playback) => {
        playbackRef.current = value;
        setPlayback(value);
    }, []);
    const latest = useRef({ table, settings, base: (octave + 1) * 12 });
    latest.current = { table, settings, base: (octave + 1) * 12 };
    const publish = useCallback(() => {
        setActiveNotes(
            Object.fromEntries(
                [...held.current].map(([key, note]) => [key, note.midi]),
            ),
        );
    }, []);
    const stopComposition = useCallback(() => {
        pendingPlay.current = null;
        transport.current?.stop();
        transport.current = null;
        updatePlayback({ status: "stopped", position: 0 });
    }, [updatePlayback]);
    const stopAll = useCallback(() => {
        stopComposition();
        held.current.clear();
        voices.current.forEach((voice) => voice.kill());
        voices.current.clear();
        if (context.current && master.current)
            master.current.gain.setTargetAtTime(
                0,
                context.current.currentTime,
                0.005,
            );
        setActiveNotes({});
    }, [stopComposition]);
    const ensureContext = useCallback(async () => {
        if (!context.current) {
            context.current = new AudioContext({ latencyHint: "interactive" });
            master.current = outputBus(
                context.current,
                latest.current.settings.volume,
            );
        }
        const ctx = context.current;
        if (ctx.state === "suspended") await ctx.resume();
        return ctx;
    }, []);
    const playComposition = useCallback(
        async (score: Composition, tempo: number, position = 0) => {
            stopAll();
            if (!latest.current.table) return;
            const token = Symbol("composition");
            pendingPlay.current = token;
            try {
                const ctx = await ensureContext();
                if (
                    !mounted.current ||
                    pendingPlay.current !== token ||
                    !latest.current.table
                )
                    return;
                master.current!.gain.setTargetAtTime(
                    latest.current.settings.volume / 3,
                    ctx.currentTime,
                    0.01,
                );
                const offset =
                    position >= score.duration ? 0 : Math.max(0, position);
                const next = new CompositionTransport(
                    ctx,
                    master.current!,
                    score,
                    tempo,
                    offset,
                    () => latest.current,
                    () => {
                        if (transport.current !== next) return;
                        transport.current = null;
                        updatePlayback({
                            status: "stopped",
                            position: score.duration,
                        });
                    },
                );
                transport.current = next;
                next.start();
                updatePlayback({ status: "playing", position: offset });
                pendingPlay.current = null;
                setError(null);
            } catch (cause) {
                if (!mounted.current || pendingPlay.current !== token) return;
                stopComposition();
                setError(
                    cause instanceof Error
                        ? cause.message
                        : "Nie udało się odtworzyć utworu",
                );
            }
        },
        [stopAll, ensureContext, updatePlayback, stopComposition],
    );
    const pauseComposition = useCallback(() => {
        const position =
            transport.current?.position() ?? playbackRef.current.position;
        pendingPlay.current = null;
        transport.current?.stop();
        transport.current = null;
        updatePlayback({ status: "paused", position });
    }, [updatePlayback]);
    const getCompositionPosition = useCallback(
        () => transport.current?.position() ?? playbackRef.current.position,
        [],
    );
    const seekComposition = useCallback(
        (score: Composition, tempo: number, position: number) => {
            if (playbackRef.current.status === "playing")
                void playComposition(score, tempo, position);
            else {
                pendingPlay.current = null;
                updatePlayback({ status: "paused", position });
            }
        },
        [playComposition, updatePlayback],
    );
    const noteOff = useCallback(
        (id: string) => {
            if (!held.current.has(id) && !voices.current.has(id)) return;
            held.current.delete(id);
            voices.current.get(id)?.release();
            voices.current.delete(id);
            publish();
        },
        [publish],
    );
    const noteOn = useCallback(
        async (id: string, offset: number) => {
            stopComposition();
            if (
                !latest.current.table ||
                held.current.has(id) ||
                held.current.size >= 8
            )
                return;
            const token = Symbol(id);
            held.current.set(id, { midi: latest.current.base + offset, token });
            publish();
            try {
                const ctx = await ensureContext();
                const note = held.current.get(id);
                if (
                    !mounted.current ||
                    !note ||
                    note.token !== token ||
                    !latest.current.table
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
                    current.table!,
                    note.midi,
                    current.settings,
                );
                voices.current.set(id, voice);
                window.setTimeout(() => {
                    if (voices.current.get(id) === voice) noteOff(id);
                }, 30000);
                setError(null);
            } catch (cause) {
                if (!mounted.current) return;
                noteOff(id);
                setError(
                    cause instanceof Error
                        ? cause.message
                        : "Nie udało się uruchomić audio",
                );
            }
        },
        [publish, noteOff, stopComposition, ensureContext],
    );
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            pendingPlay.current = null;
            transport.current?.stop();
            transport.current = null;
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
        if (context.current && master.current && transport.current)
            master.current.gain.setTargetAtTime(
                settings.volume / 3,
                context.current.currentTime,
                0.01,
            );
    }, [settings.volume]);
    useEffect(() => {
        const down = (event: KeyboardEvent) => {
            if (
                event.ctrlKey ||
                event.altKey ||
                event.metaKey ||
                event.isComposing
            )
                return;
            if (event.code === "Escape") {
                stopAll();
                return;
            }
            const offset = keyboardOffset(event.code);
            if (offset === undefined) return;
            // Capture before focused controls: piano shortcuts belong to the whole app.
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) void noteOn(event.code, offset);
        };
        const up = (event: KeyboardEvent) => {
            if (keyboardOffset(event.code) === undefined) return;
            event.preventDefault();
            event.stopPropagation();
            noteOff(event.code);
        };
        const visibility = () => {
            if (document.hidden) stopAll();
        };
        window.addEventListener("keydown", down, true);
        window.addEventListener("keyup", up, true);
        window.addEventListener("blur", stopAll);
        document.addEventListener("visibilitychange", visibility);
        return () => {
            window.removeEventListener("keydown", down, true);
            window.removeEventListener("keyup", up, true);
            window.removeEventListener("blur", stopAll);
            document.removeEventListener("visibilitychange", visibility);
        };
    }, [noteOn, noteOff, stopAll]);
    const composition: CompositionControls = {
        ...playback,
        play: playComposition,
        pause: pauseComposition,
        stop: stopComposition,
        seek: seekComposition,
        getPosition: getCompositionPosition,
    };
    return { activeNotes, error, stopAll, composition };
}
