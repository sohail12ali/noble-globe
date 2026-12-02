import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CITIES, REGION_TABS, type Place, type RegionGroup } from '../lib/cities'
import { PERIODS, type PeriodId } from '../lib/periods'
import { fold, searchWorld, type WorldCities } from '../lib/worldCities'
import { Icon } from './Icons'

type Props = {
  selected: Place
  savedIds: Set<string>
  world: WorldCities | null
  periodsByCity: Record<string, PeriodId>
  onSelect: (place: Place) => void
  onLocate: () => void
  onClose: () => void
}

/** One focused place to choose a city: search 37k cities, or browse saved, sacred and regions. */
export function CityPicker({ selected, savedIds, world, periodsByCity, onSelect, onLocate, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState<Exclude<RegionGroup, 'all' | 'saved'>>('sacred')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const results = useMemo(() => {
    const q = fold(query.trim())
    if (q.length < 2) return []
    const curated = CITIES.filter((c) => fold(`${c.name} ${c.region} ${c.arabic ?? ''}`).includes(q))
    const seen = new Set(curated.map((c) => `${fold(c.name)}|${fold(c.region)}`))
    const fromWorld = world ? searchWorld(world, query, 24).filter((p) => !seen.has(`${fold(p.name)}|${fold(p.region)}`)) : []
    return [...curated, ...fromWorld].slice(0, 24)
  }, [query, world])

  const saved = CITIES.filter((c) => savedIds.has(c.id))
  const regionCities = CITIES.filter((c) => c.group === region)

  const choose = (p: Place) => {
    onSelect(p)
    onClose()
  }

  const chip = (c: Place) => {
    const period = periodsByCity[c.id]
    return (
      <button
        key={c.id}
        type="button"
        className={`pick-chip ${c.id === selected.id ? 'is-on' : ''}`}
        style={{ '--swatch': period ? PERIODS[period].color : 'var(--muted)' } as CSSProperties}
        onClick={() => choose(c)}
      >
        <span className="pick-dot" />
        {c.name}
      </button>
    )
  }

  return (
    <div className="picker-backdrop" onClick={onClose}>
      <div className="picker" role="dialog" aria-label="Choose a city" onClick={(e) => e.stopPropagation()}>
        <div className="picker-search">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) choose(results[0])
            }}
            placeholder={world ? `Search ${world.count.toLocaleString()} cities…` : 'Search cities…'}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="btn-icon sm" onClick={onClose} aria-label="Close">
            <Icon name="close" size={15} />
          </button>
        </div>

        {query.trim().length >= 2 ? (
          <ul className="picker-results">
            {results.length === 0 ? <li className="picker-empty">No city matches “{query}”.</li> : null}
            {results.map((p, i) => {
              const period = periodsByCity[p.id]
              return (
                <li key={p.id}>
                  <button type="button" className={i === 0 ? 'is-first' : ''} onClick={() => choose(p)}>
                    <span
                      className="pick-dot"
                      style={{ '--swatch': period ? PERIODS[period].color : 'var(--muted)' } as CSSProperties}
                    />
                    <span className="picker-name">{p.name}</span>
                    {p.arabic ? (
                      <span className="picker-ar" lang="ar">
                        {p.arabic}
                      </span>
                    ) : null}
                    <span className="picker-region">{p.region}</span>
                    {i === 0 ? <kbd>Enter</kbd> : null}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="picker-browse">
            <button
              type="button"
              className="picker-locate"
              onClick={() => {
                onLocate()
                onClose()
              }}
            >
              <Icon name="locate" size={17} />
              Use my location
            </button>

            {saved.length ? (
              <section>
                <p className="eyebrow">Saved</p>
                <div className="pick-chips">{saved.map(chip)}</div>
              </section>
            ) : null}

            <section>
              <div className="picker-tabs" role="tablist">
                {REGION_TABS.filter((t) => t.id !== 'all' && t.id !== 'saved').map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={region === t.id}
                    onClick={() => setRegion(t.id as Exclude<RegionGroup, 'all' | 'saved'>)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="pick-chips">{regionCities.map(chip)}</div>
            </section>
            <p className="picker-hint">Or click anywhere on the globe to pick the nearest city.</p>
          </div>
        )}
      </div>
    </div>
  )
}
