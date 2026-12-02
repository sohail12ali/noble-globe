import { useEffect, useMemo, useState } from 'react'

export type Ayah = { s: number; a: number; n: string; ar: string; en: string }
export type Name = { n: number; ar: string; tr: string; en: string }

/** Short, well-known words of remembrance for the scrolling strip. */
export const DHIKR: { ar: string; tr: string; en: string }[] = [
  { ar: 'سُبْحَانَ ٱللَّٰهِ', tr: 'SubḥānAllāh', en: 'Glory be to Allah' },
  { ar: 'ٱلْحَمْدُ لِلَّٰهِ', tr: 'Alḥamdulillāh', en: 'All praise is for Allah' },
  { ar: 'ٱللَّٰهُ أَكْبَرُ', tr: 'Allāhu Akbar', en: 'Allah is the Greatest' },
  { ar: 'لَا إِلَٰهَ إِلَّا ٱللَّٰهُ', tr: 'Lā ilāha illā Allāh', en: 'There is no god but Allah' },
  { ar: 'أَسْتَغْفِرُ ٱللَّٰهَ', tr: 'Astaghfirullāh', en: 'I seek Allah’s forgiveness' },
  { ar: 'سُبْحَانَ ٱللَّٰهِ وَبِحَمْدِهِ', tr: 'SubḥānAllāhi wa biḥamdih', en: 'Glory and praise be to Allah' },
  { ar: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِٱللَّٰهِ', tr: 'Lā ḥawla wa lā quwwata illā billāh', en: 'There is no power nor strength except through Allah' },
  { ar: 'حَسْبُنَا ٱللَّٰهُ وَنِعْمَ ٱلْوَكِيلُ', tr: 'Ḥasbunallāhu wa niʿmal-wakīl', en: 'Allah is sufficient for us, and He is the best Disposer of affairs' },
]

let ayatPromise: Promise<Ayah[]> | null = null
let namesPromise: Promise<Name[]> | null = null

/** Curated, self-contained verses (prayer, remembrance, patience, hope); see scripts/build-data.mjs. */
export function loadAyat() {
  ayatPromise ??= fetch(`${import.meta.env.BASE_URL}data/reflections.json`)
    .then((r) => r.json() as Promise<Ayah[]>)
    .catch(() => [])
  return ayatPromise
}

export function loadNames() {
  namesPromise ??= fetch(`${import.meta.env.BASE_URL}data/asma.json`)
    .then((r) => r.json() as Promise<Name[]>)
    .catch(() => [])
  return namesPromise
}

export function useAyatAndNames() {
  const [ayat, setAyat] = useState<Ayah[]>([])
  const [names, setNames] = useState<Name[]>([])
  useEffect(() => {
    let alive = true
    void loadAyat().then((x) => alive && setAyat(x))
    void loadNames().then((x) => alive && setNames(x))
    return () => {
      alive = false
    }
  }, [])
  return { ayat, names }
}

/**
 * A shuffled walk through `count` items that advances every `intervalMs`,
 * never repeating until every item has been shown once.
 */
export function useShuffledIndex(count: number, intervalMs: number, paused = false) {
  const order = useMemo(() => {
    const idx = Array.from({ length: count }, (_, i) => i)
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[idx[i], idx[j]] = [idx[j], idx[i]]
    }
    return idx
  }, [count])
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (paused || count === 0) return
    const id = window.setInterval(() => setStep((s) => s + 1), intervalMs)
    return () => window.clearInterval(id)
  }, [count, intervalMs, paused])
  const next = () => setStep((s) => s + 1)
  return { index: count ? order[step % count] : -1, step, next }
}
