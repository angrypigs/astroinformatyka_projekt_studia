import type { KeyboardEvent } from "react";

const TABS = [
    { id: "preparation", label: "Przygotowanie" },
    { id: "synthesis", label: "Synteza" },
    { id: "usage", label: "Użycie" },
] as const;
export type WorkflowTab = (typeof TABS)[number]["id"];

export function WorkflowTabs({
    value,
    onChange,
}: {
    value: WorkflowTab;
    onChange: (tab: WorkflowTab) => void;
}) {
    function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
        let next: number;
        if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
        else if (event.key === "ArrowLeft")
            next = (index - 1 + TABS.length) % TABS.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = TABS.length - 1;
        else return;
        event.preventDefault();
        onChange(TABS[next].id);
        document.getElementById(`tab-${TABS[next].id}`)?.focus();
    }
    return (
        <div
            role="tablist"
            aria-label="Etapy pracy"
            className="mb-6 flex gap-1 border-b border-divider justify-center"
        >
            {TABS.map((item, index) => (
                <button
                    key={item.id}
                    id={`tab-${item.id}`}
                    role="tab"
                    aria-selected={value === item.id}
                    aria-controls={`panel-${item.id}`}
                    tabIndex={value === item.id ? 0 : -1}
                    onClick={() => onChange(item.id)}
                    onKeyDown={(event) => navigate(event, index)}
                    className={`border-b-2 px-4 py-3 font-semibold ${value === item.id ? "border-accent text-accent-text" : "border-transparent text-muted hover:text-emphasis"}`}
                >
                    {item.label}
                </button>
            ))}
        </div>
    );
}
