"""Server-side, band-limited wavetable oscillator -> PCM16 mono WAV."""
from io import BytesIO
import wave
import numpy as np

SAMPLE_RATE = 44100
FREQUENCY = 440 * 2 ** ((60 - 69) / 12)  # C4, same pitch for all objects
DURATION = 3.0


def render_tone(samples):
    table = np.asarray(samples, dtype=float)
    if table.ndim != 1 or len(table) < 64 or not np.isfinite(table).all():
        raise ValueError('Invalid wavetable')
    spectrum = np.fft.rfft(table)
    harmonics = np.arange(len(spectrum))
    spectrum[0] = 0
    spectrum[harmonics * FREQUENCY >= SAMPLE_RATE * .45] = 0
    table = np.fft.irfft(spectrum, n=len(table))
    positions = np.arange(round(DURATION*SAMPLE_RATE)) * FREQUENCY/SAMPLE_RATE * len(table)
    left = np.floor(positions).astype(np.int64)
    fraction = positions-left
    signal = table[left % len(table)]*(1-fraction) + table[(left+1) % len(table)]*fraction
    fade = round(.03*SAMPLE_RATE)
    ramp = np.sin(np.linspace(0,np.pi/2,fade))**2
    signal[:fade] *= ramp
    signal[-fade:] *= ramp[::-1]
    # Equal RMS makes comparisons less dependent on waveform peak shape.
    rms = np.sqrt(np.mean(signal**2))
    if rms <= 1e-12:
        raise ValueError('Silent wavetable')
    signal *= min(.15/rms, .8/max(np.max(np.abs(signal)),1e-12))
    pcm = np.rint(signal*32767).astype('<i2')
    result = BytesIO()
    with wave.open(result,'wb') as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(SAMPLE_RATE)
        output.writeframes(pcm.tobytes())
    return result.getvalue()
