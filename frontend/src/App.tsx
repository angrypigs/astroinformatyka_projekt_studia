import { useEffect, useState } from "react";
import { loadWavetables, type Wavetable } from "./api";
import { PreparationScreen } from "./screens/PreparationScreen";
import { SynthesisScreen } from "./screens/SynthesisScreen";
import { UsageScreen } from "./screens/UsageScreen";
import { WavetablePicker } from "./components/WavetablePicker";
import { WorkflowTabs, type WorkflowTab } from "./components/WorkflowTabs";
import { DEFAULT_SETTINGS, type SynthSettings } from "./audio/synth";

export default function App() {
    const [data, setData] = useState<Wavetable[] | null>(null);
    const [selectedId, setSelectedId] = useState("");
    const [tab, setTab] = useState<WorkflowTab>("synthesis");
    const [settings, setSettings] = useState<SynthSettings>(DEFAULT_SETTINGS);
    const [octave, setOctave] = useState(4);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        const controller = new AbortController();
        loadWavetables(controller.signal)
            .then((items) => {
                setData(items);
                setSelectedId(items[0]?.id ?? "");
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted)
                    setError(
                        cause instanceof Error
                            ? cause.message
                            : "Nie udało się odczytać danych",
                    );
            });
        return () => controller.abort();
    }, []);
    if (error)
        return (
            <p role="alert">
                {error}. Sprawdź, czy serwer działa na porcie 8000.
            </p>
        );
    if (data === null) return <p>Wczytywanie…</p>;
    if (!data.length)
        return <p>Brak wavetabli. Uruchom skrypt prepare_wavetables.py.</p>;
    const selected = data.find((item) => item.id === selectedId) ?? data[0];
    return (
        <main className="max-w-5xl">
            <WavetablePicker
                options={data}
                value={selected.id}
                onChange={setSelectedId}
            />
            <WorkflowTabs value={tab} onChange={setTab} />
            <section
                id="panel-preparation"
                role="tabpanel"
                aria-labelledby="tab-preparation"
                hidden={tab !== "preparation"}
            >
                <PreparationScreen selected={selected} />
            </section>
            <section
                id="panel-synthesis"
                role="tabpanel"
                aria-labelledby="tab-synthesis"
                hidden={tab !== "synthesis"}
            >
                <SynthesisScreen
                    key={selected.id}
                    wavetable={selected}
                    active={tab === "synthesis"}
                    settings={settings}
                    onSettingsChange={setSettings}
                    octave={octave}
                    onOctaveChange={setOctave}
                />
            </section>
            <section
                id="panel-usage"
                role="tabpanel"
                aria-labelledby="tab-usage"
                hidden={tab !== "usage"}
            >
                <UsageScreen
                    key={selected.id}
                    wavetable={selected}
                    settings={settings}
                    octave={octave}
                    onOctaveChange={setOctave}
                    active={tab === "usage"}
                />
            </section>
        </main>
    );
}
