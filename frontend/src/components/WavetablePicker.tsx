import type { WavetableSummary } from "../api";

interface Props {
    options: WavetableSummary[];
    value: string;
    onChange: (id: string) => void;
}

export function WavetablePicker({ options, value, onChange }: Props) {
    return (
        <div className="mb-4 flex flex-wrap justify-center items-center gap-2">
            <label htmlFor="wavetable">Gwiazda / wavetable</label>
            <select
                id="wavetable"
                value={value}
                className="rounded border px-2 py-1"
                onChange={(event) => onChange(event.target.value)}
            >
                {options.map((item) => (
                    <option key={item.id} value={item.id}>
                        {item.id}
                    </option>
                ))}
            </select>
        </div>
    );
}
