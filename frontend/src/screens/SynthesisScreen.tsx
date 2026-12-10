import { useEffect, useMemo, useRef, useState } from "react";
import type { Wavetable } from "../api";
import {
    fourierTable,
    renderPreview,
    wavBlob,
    type SynthSettings,
} from "../audio/synth";
import { AudioWaveform } from "../components/AudioWaveform";
import { ScreenHeader } from "../components/ScreenHeader";
import { AdsrEditor } from "../components/AdsrEditor";
import { SliderControl } from "../components/SliderControl";

interface SettingControl {
    key: keyof SynthSettings;
    label: string;
    min: number;
    max: number;
    step: number;
    unit?: string;
}
const SOUND_CONTROLS: SettingControl[] = [
    { key: "voices", label: "Głosy unison", min: 1, max: 7, step: 1 },
    {
        key: "detune",
        label: "Rozstrojenie",
        min: 0,
        max: 30,
        step: 0.5,
        unit: " ct",
    },
    { key: "width", label: "Szerokość stereo", min: 0, max: 1, step: 0.05 },
    {
        key: "cutoff",
        label: "Filtr dolnoprzepustowy",
        min: 200,
        max: 16000,
        step: 100,
        unit: " Hz",
    },
    { key: "volume", label: "Głośność", min: 0, max: 0.6, step: 0.01 },
];
const ADSR_CONTROLS: SettingControl[] = [
    {
        key: "attack",
        label: "Attack",
        min: 0,
        max: 2,
        step: 0.001,
        unit: " s",
    },
    {
        key: "decay",
        label: "Decay",
        min: 0,
        max: 2,
        step: 0.001,
        unit: " s",
    },
    {
        key: "sustain",
        label: "Sustain",
        min: 0,
        max: 1,
        step: 0.01,
    },
    {
        key: "release",
        label: "Release",
        min: 0,
        max: 4,
        step: 0.001,
        unit: " s",
    },
];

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
    return (
        <section className="w-full">
            <ScreenHeader title="Synteza / unison i ADSR" />
            <section aria-labelledby="sound-controls-title" className="mb-8">
                <h3
                    id="sound-controls-title"
                    className="mb-4 text-lg font-semibold"
                >
                    Brzmienie i próbka
                </h3>
                <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                    {SOUND_CONTROLS.map(({ key, ...props }) => (
                        <SliderControl
                            key={key}
                            {...props}
                            value={settings[key]}
                            onChange={(value) =>
                                onSettingsChange({ ...settings, [key]: value })
                            }
                        />
                    ))}
                </div>
                <div className="my-4 grid grid-cols-2 items-end gap-4 md:grid-cols-3">
                    <SliderControl
                        label="Oktawa"
                        value={octave}
                        onChange={onOctaveChange}
                        min={2}
                        max={6}
                        step={1}
                    />
                    <SliderControl
                        label="Przytrzymanie w próbce"
                        value={hold}
                        onChange={setHold}
                        min={0.3}
                        max={5}
                        step={0.1}
                        unit=" s"
                    />
                    <button
                        className="justify-self-start rounded border px-3 py-1"
                        onClick={() => setRevision((value) => value + 1)}
                    >
                        Renderuj ponownie
                    </button>
                </div>
            </section>
            <section aria-labelledby="adsr-controls-title" className="mb-8">
                <h3
                    id="adsr-controls-title"
                    className="mb-4 text-lg font-semibold"
                >
                    ADSR
                </h3>
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    {ADSR_CONTROLS.map(({ key, ...props }) => (
                        <SliderControl
                            key={key}
                            {...props}
                            value={settings[key]}
                            onChange={(value) =>
                                onSettingsChange({ ...settings, [key]: value })
                            }
                        />
                    ))}
                </div>
                <AdsrEditor settings={settings} onChange={onSettingsChange} />
            </section>
            {error && <p role="alert">{error}</p>}
            <p role="status" className="h-6 text-sm">
                {busy ? "Aktualizuję próbkę…" : "\u00a0"}
            </p>
            <div className="min-h-[240px]">
                {preview && (
                    <div>
                        <p>Wynik: C{octave} · unison + filtr + ADSR · stereo</p>
                        <AudioWaveform audio={preview.audio} />
                        <button
                            type="button"
                            className="mt-3 rounded border px-3 py-1 disabled:opacity-50"
                            disabled={busy}
                            onClick={() => {
                                const link = document.createElement("a");
                                link.href = preview.url;
                                link.download = `${wavetable.id}_synth.wav`;
                                link.click();
                            }}
                        >
                            Pobierz WAV
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
}
