export function AudioWaveform({ audio }: { audio: AudioBuffer }) {
    const samples = audio.getChannelData(0);
    const count = 600;
    const bars = Array.from({ length: count }, (_, i) => {
        const first = Math.floor((i * samples.length) / count);
        const last = Math.floor(((i + 1) * samples.length) / count);
        let min = 0,
            max = 0;
        for (let j = first; j < last; j++) {
            min = Math.min(min, samples[j]);
            max = Math.max(max, samples[j]);
        }
        return (
            <line key={i} x1={i} x2={i} y1={55 - max * 50} y2={55 - min * 50} />
        );
    });
    return (
        <svg
            viewBox="0 0 600 120"
            className="w-full max-w-3xl"
            role="img"
            aria-label="Przebieg dźwięku po syntezie, kanał lewy"
        >
            <path d="M0 55H600" className="stroke-chart-grid" />
            <g className="stroke-chart" strokeWidth="1">
                {bars}
            </g>
            <text x="0" y="115" fontSize="10">
                0 s
            </text>
            <text x="600" y="115" textAnchor="end" fontSize="10">
                {audio.duration.toFixed(2)} s
            </text>
        </svg>
    );
}
