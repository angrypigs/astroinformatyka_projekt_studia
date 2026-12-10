import type { Composition } from "./compositions";
import { startVoice, type FourierTable, type SynthSettings } from "./synth";

type Voice = ReturnType<typeof startVoice>;

// Only the next 120 ms are scheduled. Note timing uses the audio clock, not setInterval.
export class CompositionTransport {
    private timer: number | null = null;
    private voices = new Set<Voice>();
    private bus: GainNode;
    private origin = 0;
    private next = 0;
    private stopped = true;

    constructor(
        private context: AudioContext,
        destination: AudioNode,
        private score: Composition,
        private tempo: number,
        private offset: number,
        private sound: () => {
            table: FourierTable | null;
            settings: SynthSettings;
        },
        private onEnded: () => void,
    ) {
        this.bus = context.createGain();
        this.bus.connect(destination);
    }

    start() {
        this.stopped = false;
        this.origin = this.context.currentTime + 0.03;
        this.next = this.score.notes.findIndex(
            (note) => note.time + note.duration > this.offset,
        );
        if (this.next === -1) this.next = this.score.notes.length;
        this.tick();
        if (!this.stopped)
            this.timer = window.setInterval(() => this.tick(), 25);
    }

    position() {
        return Math.min(
            this.score.duration,
            this.offset +
                Math.max(0, this.context.currentTime - this.origin) *
                    this.tempo,
        );
    }

    stop() {
        if (this.stopped) return;
        this.stopped = true;
        if (this.timer !== null) window.clearInterval(this.timer);
        this.timer = null;
        // Also mute release tails and notes already scheduled in the look-ahead window.
        this.bus.gain.setTargetAtTime(0, this.context.currentTime, 0.005);
        this.voices.forEach((voice) => voice.kill());
        this.voices.clear();
        const bus = this.bus;
        window.setTimeout(() => bus.disconnect(), 60);
    }

    private tick() {
        if (this.stopped) return;
        const now = this.context.currentTime;
        while (this.next < this.score.notes.length) {
            const note = this.score.notes[this.next];
            const start = this.origin + (note.time - this.offset) / this.tempo;
            if (start > now + 0.12) break;
            this.next++;
            const end =
                this.origin +
                (note.time + note.duration - this.offset) / this.tempo;
            if (end <= now) continue;
            const current = this.sound();
            if (!current.table) continue;
            const gain = this.context.createGain();
            gain.gain.value = note.velocity;
            gain.connect(this.bus);
            const voice = startVoice(
                this.context,
                gain,
                current.table,
                note.midi,
                current.settings,
                Math.max(now, start),
                () => {
                    this.voices.delete(voice);
                    gain.disconnect();
                },
            );
            this.voices.add(voice);
            voice.release(end);
        }
        if (
            this.next === this.score.notes.length &&
            this.position() >= this.score.duration &&
            this.voices.size === 0
        ) {
            this.stop();
            this.onEnded();
        }
    }
}
