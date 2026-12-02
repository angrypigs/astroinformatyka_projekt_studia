import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Wavetable } from '../api'
import { DEFAULT_SETTINGS, fourierTable, renderPreview, startVoice, wavBlob, outputBus, type SynthSettings } from '../audio/synth'
import { PIANO_KEYS, keyboardOffset } from '../audio/keyboard'

const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16]
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const noteName = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`
type Voice = ReturnType<typeof startVoice>

function Waveform({ audio }: { audio: AudioBuffer }) {
  const samples = audio.getChannelData(0)
  const count = 600
  const bars = Array.from({ length: count }, (_, i) => {
    const first = Math.floor(i * samples.length / count)
    const last = Math.floor((i + 1) * samples.length / count)
    let min = 0, max = 0
    for (let j = first; j < last; j++) { min = Math.min(min, samples[j]); max = Math.max(max, samples[j]) }
    return <line key={i} x1={i} x2={i} y1={55 - max * 50} y2={55 - min * 50} />
  })
  return <svg viewBox="0 0 600 120" className="w-full max-w-3xl" role="img" aria-label="Przebieg dźwięku po syntezie, kanał lewy">
    <path d="M0 55H600" stroke="#ddd" />
    <g stroke="#6156ce" strokeWidth="1">{bars}</g>
    <text x="0" y="115" fontSize="10">0 s</text>
    <text x="600" y="115" textAnchor="end" fontSize="10">{audio.duration.toFixed(2)} s</text>
  </svg>
}

export function SynthWorkshop({ wavetable }: { wavetable: Wavetable }) {
  const [settings, setSettings] = useState<SynthSettings>(DEFAULT_SETTINGS)
  const [octave, setOctave] = useState(4)
  const [hold, setHold] = useState(1.5)
  const [active, setActive] = useState<Record<string, number>>({})
  const [preview, setPreview] = useState<{ audio: AudioBuffer; url: string } | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const context = useRef<AudioContext | null>(null)
  const master = useRef<GainNode | null>(null)
  const previewPlayer = useRef<HTMLAudioElement | null>(null)
  const voices = useRef(new Map<string, Voice>())
  const held = useRef(new Map<string, number>())
  const mounted = useRef(true)
  const table = useMemo(() => fourierTable(wavetable.samples), [wavetable.samples])
  const base = (octave + 1) * 12
  const latest = useRef({ settings, table })
  latest.current = { settings, table }

  const stopAll = useCallback(() => {
    held.current.clear()
    voices.current.forEach(voice => voice.kill())
    voices.current.clear()
    setActive({})
  }, [])
  const noteOff = useCallback((id: string) => {
    if (!held.current.has(id) && !voices.current.has(id)) return
    held.current.delete(id)
    voices.current.get(id)?.release()
    voices.current.delete(id)
    setActive(Object.fromEntries(held.current))
  }, [])
  const noteOn = useCallback(async (id: string, midi: number) => {
    if (held.current.has(id) || held.current.size >= 8) return
    held.current.set(id, midi)
    setActive(Object.fromEntries(held.current))
    try {
      if (!context.current) {
        context.current = new AudioContext({ latencyHint: 'interactive' })
        master.current = outputBus(context.current, latest.current.settings.volume)
      }
      const ctx = context.current
      if (ctx.state === 'suspended') await ctx.resume()
      if (!mounted.current || !held.current.has(id)) return
      const current = latest.current
      master.current!.gain.setTargetAtTime(current.settings.volume / 3, ctx.currentTime, 0.01)
      const voice = startVoice(ctx, master.current!, current.table, midi, current.settings)
      voices.current.set(id, voice)
      // Limit an unattended note; normal keyup still triggers its release.
      window.setTimeout(() => { if (voices.current.get(id) === voice) noteOff(id) }, 30000)
      setError(null)
    } catch (cause) {
      noteOff(id)
      setError(cause instanceof Error ? cause.message : 'Nie udało się uruchomić audio')
    }
  }, [noteOff])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      held.current.clear()
      voices.current.forEach(voice => voice.kill())
      voices.current.clear()
      void context.current?.close()
      context.current = null
      master.current = null
    }
  }, [])
  useEffect(() => { stopAll() }, [table, octave, stopAll])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])
  useEffect(() => {
    let alive = true
    setBusy(true)
    previewPlayer.current?.pause()
    const timer = window.setTimeout(() => {
      renderPreview(table, settings, base, hold).then(audio => {
        if (!alive) return
        const url = URL.createObjectURL(wavBlob(audio))
        setPreview({ audio, url })
        setBusy(false)
      }).catch(cause => {
        if (!alive) return
        setError(cause instanceof Error ? cause.message : 'Błąd renderowania')
        setBusy(false)
      })
    }, 180)
    return () => { alive = false; clearTimeout(timer) }
  }, [table, settings, base, hold, revision])

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input,select,textarea,[contenteditable="true"]')) return
      const offset = keyboardOffset(event.code)
      if (offset === undefined) return
      event.preventDefault()
      void noteOn(event.code, base + offset)
    }
    const up = (event: KeyboardEvent) => { if (keyboardOffset(event.code) !== undefined) noteOff(event.code) }
    const visibility = () => { if (document.hidden) stopAll() }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stopAll)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stopAll); document.removeEventListener('visibilitychange', visibility)
    }
  }, [base, noteOn, noteOff, stopAll])

  function control(key: keyof SynthSettings, label: string, min: number, max: number, step: number, unit = '') {
    return <label className="flex flex-col gap-1" key={key}>
      <span>{label}: <output>{settings[key]}{unit}</output></span>
      <input aria-label={label} type="range" min={min} max={max} step={step} value={settings[key]}
        onChange={event => setSettings(previous => ({ ...previous, [key]: Number(event.target.value) }))} />
    </label>
  }

  return <section className="my-8 max-w-5xl border-t border-gray-300 pt-5">
    <h2 className="mb-4 text-xl font-semibold">Synteza / unison i ADSR</h2>
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
      {control('voices', 'Głosy unison', 1, 7, 1)}
      {control('detune', 'Rozstrojenie', 0, 30, 0.5, ' ct')}
      {control('width', 'Szerokość stereo', 0, 1, 0.05)}
      {control('cutoff', 'Filtr dolnoprzepustowy', 200, 16000, 100, ' Hz')}
      {control('attack', 'Attack / narastanie', 0.005, 2, 0.005, ' s')}
      {control('decay', 'Decay / spadek do sustain', 0.005, 2, 0.005, ' s')}
      {control('sustain', 'Sustain / poziom trzymanej nuty', 0, 1, 0.05)}
      {control('release', 'Release / wybrzmienie', 0.02, 4, 0.02, ' s')}
      {control('volume', 'Głośność', 0, 0.6, 0.01)}
    </div>
    <div className="my-4 flex flex-wrap items-center gap-4">
      <label>Oktawa <select aria-label="Oktawa" className="rounded border p-1" value={octave} onChange={e => setOctave(Number(e.target.value))}>
        {[2, 3, 4, 5, 6].map(value => <option key={value} value={value}>{value}</option>)}
      </select></label>
      <label>Przytrzymanie w próbce: {hold} s <input aria-label="Przytrzymanie w próbce" type="range" min="0.3" max="5" step="0.1" value={hold} onChange={e => setHold(Number(e.target.value))} /></label>
      <button className="rounded border px-3 py-1" onClick={() => setRevision(value => value + 1)}>Renderuj ponownie</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <p role="status" className="h-6 text-sm">{busy ? 'Aktualizuję próbkę…' : '\u00a0'}</p>
    <div className="min-h-[240px]">
    {preview && <div>
      <p>Wynik: {noteName(base)} · unison + filtr + ADSR · stereo</p>
      <Waveform audio={preview.audio} />
      <audio ref={previewPlayer} key={preview.url} controls src={preview.url} aria-label="Dźwięk po syntezie"
        onPlay={event => { if (busy) event.currentTarget.pause() }} />
      <a className="ml-3 underline" href={preview.url} aria-disabled={busy} onClick={event => { if (busy) event.preventDefault() }} download={`${wavetable.id}_synth.wav`}>Pobierz WAV</a>
    </div>}
    </div>
    <h3 className="mb-2 mt-6 text-lg font-semibold">Piano / live</h3>
    <p className="mb-3 text-sm">Graj: Q 2 W 3 E R 5 T 6 Y 7 U I 9 O 0 P. Litery: białe klawisze; cyfry: półtony. Mysz / dotyk również działają. Puść klawisz, aby usłyszeć release. Ustawienia dotyczą nowych nut.</p>
    <div className="relative h-44 w-full max-w-3xl select-none" role="group" aria-label="Klawiatura pianina">
      {Array.from({ length: 17 }, (_, offset) => {
        const whiteIndex = WHITE.indexOf(offset)
        const black = whiteIndex === -1
        const leftWhite = WHITE.filter(value => value < offset).length - 1
        const midi = base + offset
        const pressed = Object.values(active).includes(midi)
        return <button key={midi} type="button" aria-label={`Zagraj ${noteName(midi)}`} aria-pressed={pressed}
          style={{ left: `${black ? (leftWhite + 1) * 10 - 3 : whiteIndex * 10}%`, width: black ? '6%' : '10%', touchAction: 'none' }}
          className={`absolute top-0 flex flex-col items-center justify-end rounded-b border border-gray-500 pb-3 ${black ? 'z-10 h-28 text-white' : 'h-44 text-black'} ${pressed ? (black ? 'bg-violet-600' : 'bg-violet-200') : (black ? 'bg-gray-900' : 'bg-white')}`}
          onPointerDown={e => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); void noteOn(`pointer-${e.pointerId}`, midi) }}
          onPointerUp={e => noteOff(`pointer-${e.pointerId}`)} onPointerCancel={e => noteOff(`pointer-${e.pointerId}`)}
          onLostPointerCapture={e => noteOff(`pointer-${e.pointerId}`)}
          onKeyDown={e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) void noteOn(`button-${midi}`, midi) } }}
          onKeyUp={e => { if (e.code === 'Space' || e.code === 'Enter') noteOff(`button-${midi}`) }} onBlur={() => noteOff(`button-${midi}`)}>
          <span className="text-xs">{noteName(midi)}</span>
          <span className="font-semibold">{PIANO_KEYS[offset][1]}</span>
        </button>
      })}
    </div>
    <button className="mt-3 rounded border px-3 py-1" onClick={stopAll}>Stop wszystkich nut</button>
  </section>
}
