import { useMemo } from 'react'
import { DHIKR, useAyatAndNames, useShuffledIndex } from '../lib/reflections'
import { Icon } from './Icons'

/**
 * A verse that appears, rests long enough to be read, and gives way to the next.
 * Shuffled so the same screen never repeats until every verse has been shown.
 */
export function ReflectionCard({
  variant,
  intervalMs = variant === 'tv' ? 45_000 : 60_000,
  onClose,
}: {
  variant: 'tv' | 'explore'
  intervalMs?: number
  onClose?: () => void
}) {
  const { ayat } = useAyatAndNames()
  const { index, step, next } = useShuffledIndex(ayat.length, intervalMs)
  const ayah = index >= 0 ? ayat[index] : null
  if (!ayah) return null

  // Longer verses get a slightly smaller face so they always fit the card
  const long = ayah.en.length > 170 || ayah.ar.length > 170

  return (
    <aside className={`reflection reflection-${variant} ${long ? 'is-long' : ''}`} aria-live="polite" aria-label="Reflection">
      <div className="reflection-head">
        <span className="reflection-kicker">
          <Icon name="moon" size={13} />
          Reflection
        </span>
        {variant === 'explore' ? (
          <span className="reflection-tools">
            <button type="button" className="btn-icon sm" onClick={next} aria-label="Next verse" data-tip="Next verse">
              <Icon name="chevronRight" size={15} />
            </button>
            {onClose ? (
              <button type="button" className="btn-icon sm" onClick={onClose} aria-label="Hide reflections" data-tip="Hide">
                <Icon name="close" size={14} />
              </button>
            ) : null}
          </span>
        ) : null}
      </div>
      <div className="reflection-body" key={step}>
        <p className="reflection-ar" lang="ar" dir="rtl">
          {ayah.ar}
        </p>
        <p className="reflection-en">“{ayah.en}”</p>
        <p className="reflection-ref">
          {ayah.n} · {ayah.s}:{ayah.a}
        </p>
      </div>
      <span className="reflection-timer" key={`t${step}`} style={{ animationDuration: `${intervalMs}ms` }} />
    </aside>
  )
}

/** A continuous, never-clipping strip of remembrance and the Beautiful Names. */
export function Marquee({ announcement }: { announcement?: string }) {
  const { names } = useAyatAndNames()
  const items = useMemo(() => {
    const list: { ar: string; tr: string; en: string; kind: 'dhikr' | 'name' | 'notice' }[] = []
    const shuffled = [...names].sort(() => Math.random() - 0.5).slice(0, 16)
    shuffled.forEach((n, i) => {
      list.push({ ar: n.ar, tr: n.tr, en: n.en, kind: 'name' })
      if (i % 2 === 1) {
        const d = DHIKR[(i >> 1) % DHIKR.length]
        list.push({ ...d, kind: 'dhikr' })
      }
    })
    if (announcement?.trim()) list.splice(0, 0, { ar: '', tr: 'Notice', en: announcement.trim(), kind: 'notice' })
    return list
  }, [announcement, names])

  if (!items.length) return null
  // ~7 s per item keeps the pace calm and readable from across a hall
  const duration = items.length * 7

  const row = (copy: number) => (
    <div className="marquee-row" aria-hidden={copy === 1}>
      {items.map((it, i) => (
        <span key={`${copy}-${i}`} className={`marquee-item is-${it.kind}`}>
          {it.ar ? (
            <span className="mq-ar" lang="ar">
              {it.ar}
            </span>
          ) : null}
          <span className="mq-tr">{it.tr}</span>
          <span className="mq-en">{it.en}</span>
          <i className="mq-sep" aria-hidden="true" />
        </span>
      ))}
    </div>
  )

  return (
    <div className="marquee" style={{ ['--mq-duration' as string]: `${duration}s` }}>
      <div className="marquee-track">
        {row(0)}
        {row(1)}
      </div>
    </div>
  )
}
