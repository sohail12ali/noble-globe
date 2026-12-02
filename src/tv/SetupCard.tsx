import { useEffect, useMemo, useState } from 'react'
import { CITIES } from '../lib/cities'
import { fold, searchWorld, type WorldCities } from '../lib/worldCities'
import { Icon, NobleMark } from '../components/Icons'
import type { MasjidSettings } from './masjidSettings'

/** First-run card: name the masjid and pick its city. Saved on this screen only. */
export function SetupCard({
  settings,
  world,
  onSave,
  onMore,
  onSkip,
}: {
  settings: MasjidSettings
  world: WorldCities | null
  onSave: (patch: Partial<MasjidSettings>) => void
  onMore: () => void
  onSkip: () => void
}) {
  const [name, setName] = useState(settings.name === 'Our Masjid' ? '' : settings.name)
  const [arabicName, setArabicName] = useState(settings.arabicName)
  const [place, setPlace] = useState(settings.place)
  const [placeTouched, setPlaceTouched] = useState(false)
  // Follow the home-city guess (it can land after this card opens) until a city is picked here
  useEffect(() => {
    if (!placeTouched) setPlace(settings.place)
  }, [placeTouched, settings.place])
  const [query, setQuery] = useState('')

  const matches = useMemo(() => {
    const q = fold(query.trim())
    if (q.length < 2) return []
    const curated = CITIES.filter((c) => fold(`${c.name} ${c.region}`).includes(q)).slice(0, 3)
    return [...curated, ...(world ? searchWorld(world, query, 6) : [])].slice(0, 7)
  }, [query, world])

  return (
    <div className="m-setup-backdrop">
      <form
        className="m-setup"
        onSubmit={(e) => {
          e.preventDefault()
          onSave({ name: name.trim() || 'Our Masjid', arabicName, place, placeChosen: true, configured: true })
        }}
      >
        <div className="m-setup-head">
          <NobleMark size={48} />
          <div>
            <p className="m-eyebrow">Masjid display</p>
            <h2>Set up this screen</h2>
          </div>
        </div>
        <p className="m-setup-lede">
          Give this screen your masjid’s name and city. It is saved on this screen only, so every masjid can have its
          own.
        </p>

        <label>
          <span>Masjid name</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Masjid Al-Noor" />
        </label>
        <label>
          <span>Arabic name (optional)</span>
          <input dir="rtl" lang="ar" value={arabicName} onChange={(e) => setArabicName(e.target.value)} />
        </label>
        <label>
          <span>
            City · <b>{place.name}</b>
            {place.region ? `, ${place.region}` : ''}
          </span>
          <span className="m-setup-search">
            <Icon name="search" size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={world ? `Search ${world.count.toLocaleString()} cities…` : 'Search cities…'}
            />
          </span>
        </label>
        {matches.length ? (
          <ul className="m-matches">
            {matches.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => {
                    setPlace(m)
                    setPlaceTouched(true)
                    setQuery('')
                  }}
                >
                  {m.name}
                  <small>{m.region}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="m-setup-actions">
          <button type="button" className="m-btn ghost" onClick={onSkip}>
            Not now
          </button>
          <button type="button" className="m-btn ghost" onClick={onMore}>
            <Icon name="settings" size={16} />
            Iqamah & more
          </button>
          <button type="submit" className="m-btn gold">
            Save & start
          </button>
        </div>
      </form>
    </div>
  )
}
