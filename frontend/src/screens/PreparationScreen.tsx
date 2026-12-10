import type { ProcessingStage, Wavetable } from "../api";
import { WavetablePlot } from "../components/WavetablePlot";
import { ScreenHeader } from "../components/ScreenHeader";
import { TransformationPlot } from "../components/TransformationPlot";

const STAGES: {
    id: ProcessingStage;
    title: string;
    note: string;
    xLabel: string;
    yLabel: string;
    scatter?: boolean;
    magnitude?: boolean;
}[] = [
    {
        id: "raw",
        title: "01 / Surowe pomiary",
        note: "Obserwacje w czasie. Pokazujemy wszystkie punkty o skończonym czasie i jasności.",
        xLabel: "HJD − 2450000 [dni]",
        yLabel: "I [mag]",
        scatter: true,
        magnitude: true,
    },
    {
        id: "cleaned",
        title: "02 / Czyszczenie",
        note: "Po odrzuceniu niepoprawnych pomiarów, dużych błędów i silnych punktów odstających metodą MAD.",
        xLabel: "HJD − 2450000 [dni]",
        yLabel: "I [mag]",
        scatter: true,
        magnitude: true,
    },
    {
        id: "folded",
        title: "03 / Złożenie fazowe",
        note: "Faza = ((czas − epoka) mod okres) / okres. Pomiary z wielu cykli nakładają się na jeden cykl.",
        xLabel: "Faza",
        yLabel: "I [mag]",
        scatter: true,
        magnitude: true,
    },
    {
        id: "flux",
        title: "04 / Magnitudo → strumień",
        note: "Strumień względny = 10^(−0,4 × (mag − mediana)). Większa wartość oznacza większą jasność.",
        xLabel: "Faza",
        yLabel: "Strumień względny",
        scatter: true,
    },
    {
        id: "binned",
        title: "05 / Ważone binowanie",
        note: "128 przedziałów fazy. Średnie ważone odwrotnością kwadratu niepewności strumienia; puste przedziały pomijamy.",
        xLabel: "Faza",
        yLabel: "Strumień względny",
        scatter: true,
    },
    {
        id: "interpolated",
        title: "06 / Interpolacja okresowa",
        note: "Równomierna siatka 2048 próbek, z uwzględnieniem połączenia końca i początku cyklu.",
        xLabel: "Faza",
        yLabel: "Strumień względny",
    },
    {
        id: "smoothed",
        title: "07 / Wygładzanie",
        note: "Filtr Savitzky’ego–Golaya: okno 101 próbek, wielomian stopnia 3, z cyklicznym dopełnieniem.",
        xLabel: "Faza",
        yLabel: "Strumień względny",
    },
    {
        id: "centered",
        title: "08 / Odjęcie średniej",
        note: "Usunięcie składowej stałej: fala oscyluje wokół zera.",
        xLabel: "Faza",
        yLabel: "Strumień − średnia",
    },
];

interface Props {
    selected: Wavetable;
}

export function PreparationScreen({ selected }: Props) {
    return (
        <div className="max-w-5xl">
            <ScreenHeader title="Przygotowanie / obróbka danych" />
            {selected.stages ? (
                STAGES.map((stage) => (
                    <section key={stage.id} className="mb-8">
                        <h3 className="mb-2 text-lg font-semibold leading-7">
                            {stage.title}
                        </h3>
                        <p className="mb-4 text-sm text-muted">{stage.note}</p>
                        <TransformationPlot
                            series={selected.stages![stage.id]}
                            title={stage.title}
                            xLabel={stage.xLabel}
                            yLabel={stage.yLabel}
                            scatter={stage.scatter}
                            magnitude={stage.magnitude}
                        />
                    </section>
                ))
            ) : (
                <p role="status">
                    Aby zobaczyć etapy pośrednie, uruchom ponownie
                    scripts/prepare_wavetables.py --download i odśwież stronę.
                </p>
            )}
            <section className="[&_figure]:my-0">
                <h3 className="mb-2 text-lg font-semibold leading-7">
                    09 / Normalizacja → gotowa wavetable
                </h3>
                <p className="mb-4 text-sm text-muted">
                    Podzielenie przez największą wartość bezwzględną. Szczyt
                    amplitudy wynosi 1; to fala używana w syntezie.
                </p>
                <WavetablePlot wavetable={selected} />
            </section>
        </div>
    );
}
