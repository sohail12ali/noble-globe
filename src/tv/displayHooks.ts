import { useEffect, useState } from 'react'

/** Keep the TV awake. Re-acquires after the tab becomes visible again (wake locks drop on hide). */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    type Sentinel = { release: () => Promise<void> }
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }
    if (!nav.wakeLock) return
    let sentinel: Sentinel | null = null
    let disposed = false
    const acquire = () => {
      nav.wakeLock
        ?.request('screen')
        .then((s) => {
          if (disposed) void s.release()
          else sentinel = s
        })
        .catch(() => {
          // Denied (e.g. not focused); retry on next visibility change
        })
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') acquire()
    }
    acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisible)
      void sentinel?.release().catch(() => {})
    }
  }, [enabled])
}

/** True while the pointer has moved recently; used to reveal controls and hide the cursor. */
export function usePointerActive(timeoutMs = 3500) {
  const [active, setActive] = useState(false)
  useEffect(() => {
    let timer = 0
    const poke = () => {
      setActive(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setActive(false), timeoutMs)
    }
    window.addEventListener('pointermove', poke)
    window.addEventListener('pointerdown', poke)
    window.addEventListener('keydown', poke)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', poke)
      window.removeEventListener('pointerdown', poke)
      window.removeEventListener('keydown', poke)
    }
  }, [timeoutMs])
  return active
}

/**
 * Burn-in protection for always-on panels: drift the whole layout a few pixels on a slow
 * Lissajous path (one cycle every ~20 minutes), imperceptible from the prayer hall.
 */
export function burnInOffset(nowMs: number, amplitudePx = 5) {
  const t = nowMs / 1000
  return {
    x: Math.round(Math.sin(t / 190) * amplitudePx),
    y: Math.round(Math.sin(t / 137 + 1.3) * amplitudePx),
  }
}

export type Ayah = { d: number; s: number; a: number; n: string; ar: string; en: string }
export type Name = { n: number; ar: string; tr: string; en: string }

export function useDisplayContent() {
  const [ayat, setAyat] = useState<Ayah[]>([])
  const [names, setNames] = useState<Name[]>([])
  useEffect(() => {
    const base = import.meta.env.BASE_URL
    let alive = true
    fetch(`${base}data/ayat.json`)
      .then((r) => r.json() as Promise<Ayah[]>)
      .then((x) => {
        if (alive) setAyat(x)
      })
      .catch(() => {})
    fetch(`${base}data/asma.json`)
      .then((r) => r.json() as Promise<Name[]>)
      .then((x) => {
        if (alive) setNames(x)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return { ayat, names }
}

export function dayOfYear(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(date)
    .split('-')
    .map(Number)
  const start = Date.UTC(parts[0], 0, 1)
  return Math.floor((Date.UTC(parts[0], parts[1] - 1, parts[2]) - start) / 86_400_000) + 1
}

export function isFriday(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(date) === 'Fri'
}
