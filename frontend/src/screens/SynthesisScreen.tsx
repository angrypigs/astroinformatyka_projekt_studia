import { useEffect, useMemo, useRef, useState } from "react";
import type { Wavetable } from "../api";
import {
    fourierTable,
    renderPreview,
    wavBlob,
    type SynthSettings,
} from "../audio/synth";
import { AudioWaveform } from "../components/AudioWaveform";

interface Props {
    wavetable: Wavetable;
    active: boolean;
    settings: SynthSettings;
    onSettingsChange: (settings: SynthSettings) => void;
    octave: number;
    onOctaveChange: (octave: number) => void;
}

export function SynthesisScreen({
    wavetable,
    active,
    settings,
    onSettingsChange,
    octave,
    onOctaveChange,
}: Props) {
    const [hold, setHold] = useState(1.5);
    const [preview, setPreview] = useState<{
        audio: AudioBuffer;
        url: string;
    } | null>(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [revision, setRevision] = useState(0);
    const previewPlayer = useRef<HTMLAudioElement | null>(null);
    const table = useMemo(
        () => fourierTable(wavetable.samples),
        [wavetable.samples],
    );
    const base = (octave + 1) * 12;
    useEffect(() => {
        if (!active) previewPlayer.current?.pause();
    }, [active]);
    useEffect(
        () => () => {
            if (preview) URL.revokeObjectURL(preview.url);
        },
        [preview],
    );
    useEffect(() => {
        let alive = true;
        setBusy(true);
        previewPlayer.current?.pause();
        const timer = window.setTimeout(() => {
            renderPreview(table, settings, base, hold)
                .then((audio) => {
                    if (!alive) return;
                    const url = URL.createObjectURL(wavBlob(audio));
                    setPreview({ audio, url });
                    setBusy(false);
                    setError(null);
                })
                .catch((cause) => {
                    if (!alive) return;
                    setError(
                        cause instanceof Error
                            ? cause.message
                            : "Błąd renderowania",
                    );
                    setBusy(false);
                });
        }, 180);
        return () => {
            alive = false;
            clearTimeout(timer);
        };
    }, [table, settings, base, hold, revision]);
    function control(
        key: keyof SynthSettings,
        label: string,
        min: number,
        max: number,
        step: number,
        unit = "",
    ) {
        return (
            <label className="flex flex-col gap-1" key={key}>
                <span>
                    {label}:{" "}
                    <output>
                        {settings[key]}
                        {unit}
                    </output>
                </span>
                <input
                    aria-label={label}
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={settings[key]}
                    onChange={(event) =>
                        onSettingsChange({
                            ...settings,
                            [key]: Number(event.target.value),
                        })
                    }
                />
            </label>
        );
    }
    return (
        <section className="my-8 max-w-5xl border-t border-divider pt-5">
            <h2 className="mb-4 text-xl font-semibold">
                Synteza / unison i ADSR
            </h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                {control("voices", "Głosy unison", 1, 7, 1)}
                {control("detune", "Rozstrojenie", 0, 30, 0.5, " ct")}
                {control("width", "Szerokość stereo", 0, 1, 0.05)}
                {control(
                    "cutoff",
                    "Filtr dolnoprzepustowy",
                    200,
                    16000,
                    100,
                    " Hz",
                )}
                {control(
                    "attack",
                    "Attack / narastanie",
                    0.005,
                    2,
                    0.005,
                    " s",
                )}
                {control(
                    "decay",
                    "Decay / spadek do sustain",
                    0.005,
                    2,
                    0.005,
                    " s",
                )}
                {control(
                    "sustain",
                    "Sustain / poziom trzymanej nuty",
                    0,
                    1,
                    0.05,
                )}
                {control(
                    "release",
                    "Release / wybrzmienie",
                    0.02,
                    4,
                    0.02,
                    " s",
                )}
                {control("volume", "Głośność", 0, 0.6, 0.01)}
            </div>
            <div className="my-4 grid grid-cols-2 items-end gap-4 md:grid-cols-3">
                <label className="flex flex-col gap-1">
                    <span>
                        Oktawa: <output>{octave}</output>
                    </span>
                    <input
                        aria-label="Oktawa"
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
                <label className="flex flex-col gap-1">
                    <span>
                        Przytrzymanie w próbce: <output>{hold} s</output>
                    </span>
                    <input
                        aria-label="Przytrzymanie w próbce"
                        type="range"
                        min="0.3"
                        max="5"
                        step="0.1"
                        value={hold}
                        onChange={(event) =>
                            setHold(Number(event.target.value))
                        }
                    />
                </label>
                <button
                    className="justify-self-start rounded border px-3 py-1"
                    onClick={() => setRevision((value) => value + 1)}
                >
                    Renderuj ponownie
                </button>
            </div>
            {error && <p role="alert">{error}</p>}
            <p role="status" className="h-6 text-sm">
                {busy ? "Aktualizuję próbkę…" : "\u00a0"}
            </p>
            <div className="min-h-[240px]">
                {preview && (
                    <div>
                        <p>Wynik: C{octave} · unison + filtr + ADSR · stereo</p>
                        <AudioWaveform audio={preview.audio} />
                        <audio
                            ref={previewPlayer}
                            key={preview.url}
                            controls
                            src={preview.url}
                            aria-label="Dźwięk po syntezie"
                            onPlay={(event) => {
                                if (busy) event.currentTarget.pause();
                            }}
                        />
                        <a
                            className="ml-3 underline"
                            href={preview.url}
                            aria-disabled={busy}
                            onClick={(event) => {
                                if (busy) event.preventDefault();
                            }}
                            download={`${wavetable.id}_synth.wav`}
                        >
                            Pobierz WAV
                        </a>
                    </div>
                )}
            </div>
        </section>
    );
}
