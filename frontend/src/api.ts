export interface WavetableSummary {
  id: string
  period_days: number
  sample_count: number
  quality: {
    raw_observations: number
    clean_observations: number
    phase_coverage_128: number
    mean_error_mag: number
  }
}

export interface Wavetable extends WavetableSummary {
  phase: number[]
  samples: number[]
  provenance: { photometry_url: string; catalog_url: string; raw_sha256: string; processing: string; selection: string }
}

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, { signal })
  if (!response.ok) throw new Error(`API: HTTP ${response.status}`)
  return response.json() as Promise<T>
}

export async function loadWavetables(signal: AbortSignal): Promise<Wavetable[]> {
  const items = await get<WavetableSummary[]>('/wavetables', signal)
  return Promise.all(items.map(item => get<Wavetable>(`/wavetables/${encodeURIComponent(item.id)}`, signal)))
}
