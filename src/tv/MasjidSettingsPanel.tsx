import { useMemo, useState } from 'react'
import { CITIES } from '../lib/cities'
import { METHOD_OPTIONS, type MadhabId, type MethodId } from '../lib/prayer'
import { PERIODS } from '../lib/periods'
import { fold, searchWorld, type WorldCities } from '../lib/worldCities'
import { buildSetupLink, defaultSettings, type IqamahPrayer, type MasjidSettings } from './masjidSettings'
import { soundscape } from '../lib/soundscape'

type Props = {
  settings: MasjidSettings
  world: WorldCities | null
  method: MethodId
  madhab: MadhabId
  use12Hour: boolean
  iqamahPrayers: readonly IqamahPrayer[]
  onChange: (next: MasjidSettings) => void
  onMethod: (m: MethodId) => void
  onMadhab: (m: MadhabId) => void
  onToggle12Hour: () => void
  onClose: () => void
}

export function MasjidSettingsPanel({
  settings,
  world,
  method,
  madhab,
  use12Hour,
  iqamahPrayers,
  onChange,
  onMethod,
  onMadhab,
  onToggle12Hour,
  onClose,
}: Props) {
  const [query, setQuery] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [copied, setCopied] = useState(false)
  const set = <K extends keyof MasjidSettings>(key: K, value: MasjidSettings[K]) => onChange({ ...settings, [key]: value })

  const matches = useMemo(() => {
    const q = fold(query.trim())
    if (q.length < 2) return []
    const curated = CITIES.filter((c) => fold(`${c.name} ${c.region}`).includes(q)).slice(0, 4)
    const fromWorld = world ? searchWorld(world, query, 8) : []
    return [...curated, ...fromWorld].slice(0, 10)
  }, [query, world])

  return (
    <div className="m-settings-backdrop" onClick={onClose}>
      <div className="m-settings" role="dialog" aria-label="Masjid display settings" onClick={(e) => e.stopPropagation()}>
        <div className="m-settings-head">
          <h2>Masjid Display</h2>
          <button type="button" onClick={onClose} aria-label="Close settings">
            ✕
          </button>
        </div>

        <div className="m-settings-body">
          <section>
            <h3>Identity</h3>
            <label>
              <span>Masjid name</span>
              <input value={settings.name} onChange={(e) => set('name', e.target.value)} />
            </label>
            <label>
              <span>Arabic name</span>
              <input dir="rtl" lang="ar" value={settings.arabicName} onChange={(e) => set('arabicName', e.target.value)} />
            </label>
            <label>
              <span>
                Location · <b>{settings.place.name}</b>, {settings.place.region}
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={world ? `Search ${world.count.toLocaleString()} cities…` : 'Search cities…'}
              />
            </label>
            {matches.length ? (
              <ul className="m-matches">
                {matches.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange({ ...settings, place: m, placeChosen: true })
                        setQuery('')
                      }}
                    >
                      {m.name}
                      <small>
                        {m.region} · {m.timeZone ?? 'zone estimated'}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section>
            <h3>Calculation</h3>
            <label>
              <span>Authority</span>
              <select value={method} onChange={(e) => onMethod(e.target.value as MethodId)}>
                {METHOD_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="m-seg">
              <button type="button" aria-pressed={madhab === 'shafi'} onClick={() => onMadhab('shafi')}>
                Asr · Standard
              </button>
              <button type="button" aria-pressed={madhab === 'hanafi'} onClick={() => onMadhab('hanafi')}>
                Asr · Hanafi
              </button>
              <button type="button" aria-pressed={use12Hour} onClick={onToggle12Hour}>
                {use12Hour ? '12-hour' : '24-hour'}
              </button>
            </div>
          </section>

          <section>
            <h3>Iqamah</h3>
            <div className="m-iq-grid">
              {iqamahPrayers.map((p) => {
                const rule = settings.iqamah[p]
                const update = (patch: Partial<typeof rule>) =>
                  set('iqamah', { ...settings.iqamah, [p]: { ...rule, ...patch } })
                return (
                  <div key={p} className="m-iq-row" style={{ ['--c' as string]: PERIODS[p].color }}>
                    <span className="m-iq-name">{PERIODS[p].label}</span>
                    <div className="m-seg small">
                      <button type="button" aria-pressed={rule.mode === 'offset'} onClick={() => update({ mode: 'offset' })}>
                        After adhan
                      </button>
                      <button type="button" aria-pressed={rule.mode === 'fixed'} onClick={() => update({ mode: 'fixed' })}>
                        Fixed
                      </button>
                    </div>
                    {rule.mode === 'offset' ? (
                      <label className="m-inline">
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={rule.offset}
                          onChange={(e) => update({ offset: Number(e.target.value) || 0 })}
                        />
                        <span>min</span>
                      </label>
                    ) : (
                      <input type="time" value={rule.fixed} onChange={(e) => update({ fixed: e.target.value })} />
                    )}
                  </div>
                )
              })}
            </div>
            <label>
              <span>Jumu'ah khutbah times (comma separated)</span>
              <input
                value={settings.jumuah.join(', ')}
                onChange={(e) =>
                  set(
                    'jumuah',
                    e.target.value
                      .split(',')
                      .map((t) => t.trim())
                      .filter((t) => /^\d{1,2}:\d{2}$/.test(t)),
                  )
                }
                placeholder="13:15, 14:15"
              />
            </label>
            <label>
              <span>Silence-phones screen after iqamah (minutes)</span>
              <input
                type="number"
                min={0}
                max={40}
                value={settings.prayerScreenMin}
                onChange={(e) => set('prayerScreenMin', Number(e.target.value) || 0)}
              />
            </label>
          </section>

          <section>
            <h3>Screen</h3>
            <div className="m-seg">
              <button type="button" aria-pressed={settings.tour} onClick={() => set('tour', !settings.tour)}>
                Globe tour {settings.tour ? 'on' : 'off'}
              </button>
              <button
                type="button"
                aria-pressed={settings.athanAudio}
                onClick={() => {
                  // This tap also unlocks audio playback on the TV browser
                  if (!settings.athanAudio) void soundscape.playAthan(false).then(() => soundscape.stopAthan())
                  set('athanAudio', !settings.athanAudio)
                }}
              >
                Athan audio {settings.athanAudio ? 'on' : 'off'}
              </button>
              <button type="button" aria-pressed={settings.reflections} onClick={() => set('reflections', !settings.reflections)}>
                Reflections {settings.reflections ? 'on' : 'off'}
              </button>
            </div>
            <label>
              <span>Announcement (scrolls in the bottom strip)</span>
              <textarea
                rows={2}
                value={settings.announcement}
                onChange={(e) => set('announcement', e.target.value)}
                placeholder="Tafsir circle after Maghrib on Thursday"
              />
            </label>
            <p className="m-hint">
              Settings are saved on this screen only. To set up another TV the same way, copy the setup link and open it
              there. The display keeps itself awake and drifts a few pixels to protect the panel.
            </p>
          </section>

          <section>
            <h3>Share & reset</h3>
            <div className="m-seg">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(buildSetupLink(settings)).then(() => {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 2400)
                  })
                }}
              >
                {copied ? 'Link copied ✓' : 'Copy setup link'}
              </button>
              {confirmReset ? (
                <>
                  <button
                    type="button"
                    className="m-danger"
                    onClick={() => {
                      onChange({ ...defaultSettings(), configured: false })
                      setConfirmReset(false)
                    }}
                  >
                    Yes, reset everything
                  </button>
                  <button type="button" onClick={() => setConfirmReset(false)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmReset(true)}>
                  Reset display settings
                </button>
              )}
            </div>
            {confirmReset ? (
              <p className="m-hint">Name, city, iqamah times and the announcement return to defaults on this screen.</p>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  )
}
