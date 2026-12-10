export interface SynthSettings {
    voices: number;
    detune: number;
    width: number;
    cutoff: number;
    attack: number;
    decay: number;
    sustain: number;
    release: number;
    volume: number;
}

export const DEFAULT_SETTINGS: SynthSettings = {
    voices: 3,
    detune: 7,
    width: 0.7,
    cutoff: 6000,
    attack: 0.05,
    decay: 0.3,
    sustain: 0.65,
    release: 0.6,
    volume: 0.3,
};

export interface FourierTable {
    real: Float32Array<ArrayBuffer>;
    imag: Float32Array<ArrayBuffer>;
}

// Compute once per star. Web Audio then provides band-limited oscillators at any pitch.
export function fourierTable(samples: number[]): FourierTable {
    const count = Math.min(256, Math.floor(samples.length / 2));
    const real = new Float32Array(count + 1);
    const imag = new Float32Array(count + 1);
    for (let k = 1; k <= count; k++) {
        let cosine = 0,
            sine = 0;
        for (let i = 0; i < samples.length; i++) {
            const phase = (2 * Math.PI * k * i) / samples.length;
            cosine += samples[i] * Math.cos(phase);
            sine += samples[i] * Math.sin(phase);
        }
        real[k] = (2 * cosine) / samples.length;
        imag[k] = (2 * sine) / samples.length;
    }
    return { real, imag };
}

export function startVoice(
    context: BaseAudioContext,
    destination: AudioNode,
    table: FourierTable,
    midi: number,
    settings: SynthSettings,
    start = context.currentTime,
    onEnded?: () => void,
) {
    const oscillators: OscillatorNode[] = [];
    const nodes: AudioNode[] = [];
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    const attack = Math.max(0, settings.attack);
    const decay = Math.max(0, settings.decay);
    if (attack === 0) envelope.gain.setValueAtTime(1, start);
    else envelope.gain.linearRampToValueAtTime(1, start + attack);
    if (decay === 0)
        envelope.gain.setValueAtTime(settings.sustain, start + attack);
    else
        envelope.gain.linearRampToValueAtTime(
            settings.sustain,
            start + attack + decay,
        );
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(
        Math.min(settings.cutoff, context.sampleRate * 0.45),
        start,
    );
    filter.Q.value = 0.7;
    envelope.connect(filter).connect(destination);
    nodes.push(envelope, filter);
    const wave = context.createPeriodicWave(table.real, table.imag, {
        disableNormalization: true,
    });
    for (let i = 0; i < settings.voices; i++) {
        const position =
            settings.voices === 1 ? 0 : (2 * i) / (settings.voices - 1) - 1;
        const oscillator = context.createOscillator();
        oscillator.setPeriodicWave(wave);
        oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
        oscillator.detune.value = position * settings.detune;
        const gain = context.createGain();
        gain.gain.value = 1 / settings.voices;
        const pan = context.createStereoPanner();
        pan.pan.value = position * settings.width;
        oscillator.connect(gain).connect(pan).connect(envelope);
        oscillator.start(start);
        oscillators.push(oscillator);
        nodes.push(oscillator, gain, pan);
    }
    let released = false;
    let killed = false;
    let ended = 0;
    for (const oscillator of oscillators)
        oscillator.onended = () => {
            ended++;
            if (ended === oscillators.length) {
                nodes.forEach((node) => node.disconnect());
                onEnded?.();
            }
        };
    return {
        release(at = context.currentTime) {
            if (released) return;
            released = true;
            const elapsed = Math.max(0, at - start);
            const value =
                elapsed < attack
                    ? elapsed / attack
                    : elapsed < attack + decay
                      ? 1 +
                        ((settings.sustain - 1) * (elapsed - attack)) / decay
                      : settings.sustain;
            envelope.gain.cancelScheduledValues(at);
            envelope.gain.linearRampToValueAtTime(value, at);
            if (settings.release === 0) envelope.gain.setValueAtTime(0, at);
            else
                envelope.gain.linearRampToValueAtTime(0, at + settings.release);
            oscillators.forEach((oscillator) =>
                oscillator.stop(at + settings.release + 0.02),
            );
        },
        kill() {
            if (killed || ended === oscillators.length) return;
            killed = true;
            released = true;
            envelope.gain.cancelScheduledValues(context.currentTime);
            envelope.gain.setTargetAtTime(0, context.currentTime, 0.005);
            oscillators.forEach((oscillator) =>
                oscillator.stop(context.currentTime + 0.04),
            );
        },
    };
}

export function outputBus(context: BaseAudioContext, volume: number) {
    const master = context.createGain();
    master.gain.value = volume / 3;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    master.connect(limiter).connect(context.destination);
    return master;
}

export async function renderPreview(
    table: FourierTable,
    settings: SynthSettings,
    midi: number,
    hold: number,
) {
    const context = new OfflineAudioContext(
        2,
        Math.ceil((hold + settings.release + 0.05) * 44100),
        44100,
    );
    const master = outputBus(context, settings.volume);
    const voice = startVoice(context, master, table, midi, settings, 0);
    voice.release(hold);
    return context.startRendering();
}

export function wavBlob(audio: AudioBuffer): Blob {
    const channels = audio.numberOfChannels;
    const buffer = new ArrayBuffer(44 + audio.length * channels * 2);
    const view = new DataView(buffer);
    const text = (offset: number, value: string) =>
        [...value].forEach((letter, i) =>
            view.setUint8(offset + i, letter.charCodeAt(0)),
        );
    text(0, "RIFF");
    view.setUint32(4, buffer.byteLength - 8, true);
    text(8, "WAVE");
    text(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, audio.sampleRate, true);
    view.setUint32(28, audio.sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, buffer.byteLength - 44, true);
    const data = Array.from({ length: channels }, (_, i) =>
        audio.getChannelData(i),
    );
    for (let i = 0; i < audio.length; i++)
        for (let c = 0; c < channels; c++) {
            const sample = Math.max(-1, Math.min(1, data[c][i]));
            view.setInt16(
                44 + (i * channels + c) * 2,
                Math.round(sample * (sample < 0 ? 32768 : 32767)),
                true,
            );
        }
    return new Blob([buffer], { type: "audio/wav" });
}
