import { useId } from "react";

interface Props {
    label: string;
    value: number;
    onChange: (value: number) => void;
    min: number;
    max: number;
    step: number;
    unit?: string;
    ariaLabel?: string;
    className?: string;
}

export function SliderControl({
    label,
    value,
    onChange,
    min,
    max,
    step,
    unit = "",
    ariaLabel,
    className = "",
}: Props) {
    const id = useId();
    return (
        <label htmlFor={id} className={`flex flex-col gap-2 ${className}`}>
            <span>
                {label}:{" "}
                <output htmlFor={id}>
                    {value}
                    {unit}
                </output>
            </span>
            <input
                id={id}
                aria-label={ariaLabel ?? label}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(event) => onChange(Number(event.target.value))}
            />
        </label>
    );
}
