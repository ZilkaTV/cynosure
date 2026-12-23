// /overlay/:id - the OBS browser source. Only the overlay, on a see-through page; it asks for new numbers once a minute.
import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import OverlayView from '../components/OverlayView'
import { parseOptions, startOfToday, type OverlayData } from '../lib/overlay'

const POLL_MS = 60_000

export default function Overlay() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const options = useMemo(() => parseOptions(params), [params])
  const [data, setData] = useState<OverlayData | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    document.documentElement.classList.add('overlay-mode')
    return () => document.documentElement.classList.remove('overlay-mode')
  }, [])

  useEffect(() => {
    let alive = true
    const loaded = Date.now()
    const load = async () => {
      const since = options.period === 'today' ? startOfToday() : loaded
      try {
        const res = await fetch(`/api/overlay?id=${encodeURIComponent(id)}&since=${since}`)
        if (!alive) return
        if (res.status === 404 || res.status === 400) return setProblem(options.lang === 'de' ? 'Overlay: unbekanntes Mitglied' : 'Overlay: unknown member')
        // any other failure: keep showing the last numbers
        if (!res.ok) return
        setData((await res.json()) as OverlayData)
        setProblem(null)
      } catch {
        /* offline for a moment: keep the last numbers */
      }
    }
    void load()
    const timer = setInterval(load, POLL_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [id, options.period, options.lang])

  if (problem) return <p className="m-2 inline-block rounded bg-black/70 px-3 py-1 text-sm text-white">{problem}</p>
  if (!data) return null
  return (
    <div className="p-2">
      <OverlayView data={data} options={options} />
    </div>
  )
}
