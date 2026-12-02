import { useEffect, useState } from 'react'
import { loadWavetables, type Wavetable } from './api'
import { WavetablePlot } from './components/WavetablePlot'
import { SynthWorkshop } from './components/SynthWorkshop'

export default function App() {
  const [data, setData] = useState<Wavetable[] | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [audioError, setAudioError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    loadWavetables(controller.signal).then(items => {
      setData(items)
      setSelectedId(items[0]?.id ?? '')
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Nie udało się odczytać danych')
    })
    return () => controller.abort()
  }, [])
  if (error) return <p role="alert">{error}. Sprawdź, czy serwer działa na porcie 8000.</p>
  if (data === null) return <p>Wczytywanie…</p>
  if (!data.length) return <p>Brak wavetabli. Uruchom skrypt prepare_wavetables.py.</p>
  const selected = data.find(item => item.id === selectedId) ?? data[0]
  return <>
    <label htmlFor="wavetable">Gwiazda / wavetable </label>
    <select id="wavetable" value={selected.id} className="border rounded px-2 py-1"
      onChange={event => { setSelectedId(event.target.value); setAudioError(false) }}>
      {data.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}
    </select>
    <WavetablePlot wavetable={selected} />
    <p className="mb-2">Prosty ton · C4 (261,63 Hz) · 3 sekundy · bez efektów</p>
    <audio key={`raw-${selected.id}`} controls preload="none" aria-label={`Odsłuch ${selected.id}`}
      src={`/api/wavetables/${encodeURIComponent(selected.id)}/audio`}
      onError={() => setAudioError(true)} />
    {audioError && <p role="alert">Nie udało się wczytać dźwięku. Sprawdź, czy backend został uruchomiony z aktualnym kodem.</p>}
    <SynthWorkshop key={`synth-${selected.id}`} wavetable={selected} />
  </>
}
