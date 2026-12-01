import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { GlobeLayers, GlobeSurfaceMode } from '../globe/PrayerGlobe'
import { CITIES, REGION_TABS, type Place, type RegionGroup } from '../lib/cities'
import { formatCoordinates, getLunarInfo } from '../lib/geo'
import { PERIODS, PERIOD_LIST, type PeriodId } from '../lib/periods'
import {
  HIGH_LAT_OPTIONS,
  METHOD_OPTIONS,
  compassPoint,
  formatClock,
  formatCountdown,
  formatDay,
  formatHijriDay,
  formatShortCountdown,
  formatTime,
  formatZone,
  type GlobalPulse,
  type HighLatId,
  type MadhabId,
  type MethodId,
  type PrayerSchedule,
} from '../lib/prayer'
import { MoonDisc, QiblaAstrolabe, SolarHorizonChart } from './CelestialGraphics'
import { searchWorld, type WorldCities } from '../lib/worldCities'
import { formatAgo, formatIn, formatPopulation, type WorldPulse } from '../lib/worldPulse'
import { ChronosBar, type WarpSpeed } from './ChronosBar'
import { OrbitsCard } from './Orbits'
import { LayerControls } from './LayerControls'
import type { Chrome } from '../App'

type InspectorTab = 'schedule' | 'sky' | 'configure'

type HudProps = {
  now: Date
  isLive: boolean
  warp: WarpSpeed
  selected: Place
  savedIds: Set<string>
  schedule: PrayerSchedule
  pulse: GlobalPulse
  worldPulse: WorldPulse | null
  world: WorldCities | null
  method: MethodId
  madhab: MadhabId
  highLat: HighLatId
  use12Hour: boolean
  spin: boolean
  soundOn: boolean
  zenMode: boolean
  chronosOpen: boolean
  surfaceMode: GlobeSurfaceMode
  layers: GlobeLayers
  highlight: PeriodId | null
  lockedHighlight: PeriodId | null
  locateError: string | null
  copiedShare: boolean
  shortcutsOpen: boolean
  onSelect: (place: Place) => void
  onToggleSave: (id: string) => void
  onShare: () => void
  onMethod: (method: MethodId) => void
  onMadhab: (madhab: MadhabId) => void
  onHighLat: (rule: HighLatId) => void
  onToggle12Hour: () => void
  onHoverHighlight: (period: PeriodId | null) => void
  onLockHighlight: (period: PeriodId) => void
  onToggleSpin: () => void
  onToggleSound: () => void
  onToggleZen: () => void
  onToggleChronos: () => void
  onToggleShortcuts: () => void
  onSurfaceMode: (mode: GlobeSurfaceMode) => void
  onToggleLayer: (key: keyof GlobeLayers) => void
  onZoom: (direction: number) => void
  onFaceKaaba: () => void
  onResetTilt: () => void
  onLocate: () => void
  onScrubFraction: (fraction: number) => void
  onShiftDays: (days: number) => void
  onJumpDate: (isoDate: string) => void
  onJumpPreset: (preset: 'marchEq' | 'juneSol' | 'septEq' | 'decSol') => void
  onSetWarp: (speed: WarpSpeed) => void
  onReturnLive: () => void
  onOpenMasjid: () => void
  chrome: Chrome
  onToggleChrome: (key: keyof Chrome | 'all') => void
  orbitsOpen: boolean
  onToggleOrbits: () => void
  bandOpacity: number[]
  onBandOpacity: (index: number, value: number) => void
  flow: number
  onFlow: (value: number) => void
  flowOn: boolean
  onFlowOn: (on: boolean) => void
}

export function Hud({
  now,
  isLive,
  warp,
  selected,
  savedIds,
  schedule,
  pulse,
  worldPulse,
  world,
  method,
  madhab,
  highLat,
  use12Hour,
  spin,
  soundOn,
  zenMode,
  chronosOpen,
  surfaceMode,
  layers,
  highlight,
  lockedHighlight,
  locateError,
  copiedShare,
  shortcutsOpen,
  onSelect,
  onToggleSave,
  onShare,
  onMethod,
  onMadhab,
  onHighLat,
  onToggle12Hour,
  onHoverHighlight,
  onLockHighlight,
  onToggleSpin,
  onToggleSound,
  onToggleZen,
  onToggleChronos,
  onToggleShortcuts,
  onSurfaceMode,
  onToggleLayer,
  onZoom,
  onFaceKaaba,
  onResetTilt,
  onLocate,
  onScrubFraction,
  onShiftDays,
  onJumpDate,
  onJumpPreset,
  onSetWarp,
  onReturnLive,
  onOpenMasjid,
  chrome,
  onToggleChrome,
  orbitsOpen,
  onToggleOrbits,
  bandOpacity,
  onBandOpacity,
  flow,
  onFlow,
  flowOn,
  onFlowOn,
}: HudProps) {
  const [layersOpen, setLayersOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [regionGroup, setRegionGroup] = useState<RegionGroup>('all')
  const [tab, setTab] = useState<InspectorTab>('schedule')
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const inField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      if (event.key === '/' && !inField) {
        event.preventDefault()
        searchInputRef.current?.focus()
      } else if (event.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setQuery('')
        searchInputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const cities = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return CITIES.filter((city) => {
      if (regionGroup === 'saved' && !savedIds.has(city.id)) return false
      if (regionGroup !== 'all' && regionGroup !== 'saved' && city.group !== regionGroup) return false
      if (!needle) return true
      return `${city.name} ${city.region} ${city.arabic ?? ''}`.toLowerCase().includes(needle)
    })
  }, [query, regionGroup, savedIds])

  const worldMatches = useMemo(() => {
    if (!world || query.trim().length < 2) return []
    const curated = new Set(cities.map((c) => `${c.name.toLowerCase()}|${c.region.toLowerCase()}`))
    return searchWorld(world, query, 14).filter((p) => !curated.has(`${p.name.toLowerCase()}|${p.region.toLowerCase()}`))
  }, [cities, query, world])

  useEffect(() => {
    const node = document.getElementById(`city-${selected.id}`)
    node?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [selected.id])

  const period = PERIODS[schedule.current]
  const next = PERIODS[schedule.next]
  const progress = Math.min(
    1,
    Math.max(0, (now.getTime() - schedule.currentAt) / Math.max(1, schedule.nextAt - schedule.currentAt)),
  )
  const methodInfo = METHOD_OPTIONS.find((item) => item.id === method)
  const highLatInfo = HIGH_LAT_OPTIONS.find((item) => item.id === highLat)
  const hijri = useMemo(() => formatHijriDay(now, schedule.timeZone), [now, schedule.timeZone])
  const lunar = useMemo(() => getLunarInfo(now), [now])

  const isSaved = savedIds.has(selected.id)
  const totalCities = CITIES.length
  const nextGlobal = pulse.imminent[0] ?? null
  const nowCalling = worldPulse?.recent[0] ?? null
  const nextWorld = worldPulse?.upcoming[0] ?? null

  if (zenMode) {
    return (
      <div className="zen-bar" style={{ '--period': period.color } as CSSProperties}>
        <div className="zen-summary">
          <span className="swatch" style={{ '--swatch': period.color } as CSSProperties} />
          <strong>{selected.name}</strong>
          <span>·</span>
          <span>{period.label}</span>
          <span className="zen-clock">{formatClock(now, schedule.timeZone, use12Hour)}</span>
        </div>
        <div className="zen-actions">
          <button type="button" className="tool" onClick={onToggleSpin} aria-pressed={spin}>
            {spin ? 'Pause' : 'Spin'}
          </button>
          <button type="button" className="tool" onClick={onToggleSound} aria-pressed={soundOn}>
            {soundOn ? 'Sound On' : 'Sound'}
          </button>
          <button type="button" className="tool is-gold" onClick={onToggleZen}>
            Exit Zen
          </button>
        </div>
      </div>
    )
  }

  const anyChrome = chrome.brand || chrome.panel || chrome.dock

  return (
    <div className={`ui ${chrome.brand ? '' : 'hide-brand'} ${chrome.panel ? '' : 'hide-panel'} ${chrome.dock ? '' : 'hide-dock'}`}>
      <nav className="chrome-bar" aria-label="Show or hide interface">
        <button type="button" aria-pressed={chrome.brand} onClick={() => onToggleChrome('brand')} title="Header & world pulse">
          Header
        </button>
        <button type="button" aria-pressed={chrome.dock} onClick={() => onToggleChrome('dock')} title="Controls & cities dock (B)">
          Dock
        </button>
        <button type="button" aria-pressed={chrome.panel} onClick={() => onToggleChrome('panel')} title="Inspector (I)">
          Inspector
        </button>
        <button type="button" aria-pressed={orbitsOpen} onClick={onToggleOrbits} title="Every system in its orbit (O)">
          Orbits
        </button>
        <button type="button" className="is-clean" onClick={() => onToggleChrome('all')} title="Clean screen (H)">
          {anyChrome ? 'Hide all' : 'Show all'}
        </button>
      </nav>

      {!chrome.panel ? (
        <button
          type="button"
          className="panel-tab"
          style={{ '--period': period.color } as CSSProperties}
          onClick={() => onToggleChrome('panel')}
          title="Open the inspector (I)"
        >
          <span className="swatch" style={{ '--swatch': period.color } as CSSProperties} />
          <span className="panel-tab-place">{selected.name}</span>
          <strong>{period.label}</strong>
          <span className="panel-tab-time">{formatClock(now, schedule.timeZone, use12Hour)}</span>
          <span className="panel-tab-next">
            {next.label} {formatShortCountdown(schedule.nextAt - now.getTime())}
          </span>
          <span aria-hidden="true">‹</span>
        </button>
      ) : null}

      {orbitsOpen ? <OrbitsCard onClose={onToggleOrbits} /> : null}

      <header className="brand">
        <button type="button" className="collapse-chip" onClick={() => onToggleChrome('brand')} title="Hide header">
          –
        </button>
        <div className="brand-lockup">
          <StarMark />
          <div>
            <p className="eyebrow">Noble Salah · Living Globe</p>
            <h1>Salah</h1>
          </div>
          <p className="arabic" lang="ar">
            الصلاة
          </p>
        </div>
        <p className="lede">
          A living Earth where every city glows in the prayer it is keeping — watch the Adhan roll across {worldPulse ? worldPulse.totalCities.toLocaleString() : 'thousands of'} cities, beneath the true sun and moon.
        </p>

        {/* World Pulse Radar: Global distribution + Next Imminent Adhan */}
        <div className="world-pulse">
          <div className="pulse-bar" aria-label="Share of the world's urban population in each prayer">
            {PERIOD_LIST.map((item) => {
              const share = worldPulse
                ? worldPulse.popCounts[item.id] / Math.max(1, worldPulse.totalPop)
                : pulse.counts[item.id] / totalCities
              if (share === 0) return null
              return (
                <span
                  key={item.id}
                  style={{ width: `${share * 100}%`, background: item.color }}
                  title={
                    worldPulse
                      ? `${item.label}: ${formatPopulation(worldPulse.popCounts[item.id])} people · ${worldPulse.cityCounts[item.id].toLocaleString()} cities`
                      : `${item.label}: ${pulse.counts[item.id]} cities`
                  }
                />
              )
            })}
          </div>
          {nowCalling ? (
            <button
              type="button"
              className="imminent-pill is-live"
              onClick={() => onSelect(nowCalling.place)}
              title="The adhan has just begun here: fly to it"
            >
              <span className="live-dot" style={{ '--swatch': PERIODS[nowCalling.period].color } as CSSProperties} />
              <span className="imminent-label">Calling now</span>
              <strong>{PERIODS[nowCalling.period].label}</strong>
              <span>in {nowCalling.place.name}</span>
              <span className="imminent-timer">{formatAgo(nowCalling.minutes)}</span>
            </button>
          ) : null}
          {nextWorld ? (
            <button
              type="button"
              className="imminent-pill"
              onClick={() => onSelect(nextWorld.place)}
              title="Click to fly to the next great city to hear the adhan"
            >
              <span className="swatch" style={{ '--swatch': PERIODS[nextWorld.period].color } as CSSProperties} />
              <span className="imminent-label">Next call</span>
              <strong>{PERIODS[nextWorld.period].label}</strong>
              <span>in {nextWorld.place.name}</span>
              <span className="imminent-timer">{formatIn(nextWorld.minutes)}</span>
            </button>
          ) : nextGlobal ? (
            <button
              type="button"
              className="imminent-pill"
              onClick={() => onSelect(nextGlobal.place)}
              title="Click to fly to the next global call to prayer"
            >
              <span
                className="swatch"
                style={{ '--swatch': PERIODS[nextGlobal.period].color } as CSSProperties}
              />
              <span className="imminent-label">Next call</span>
              <strong>{PERIODS[nextGlobal.period].label}</strong>
              <span>in {nextGlobal.place.name}</span>
              <span className="imminent-timer">{formatShortCountdown(nextGlobal.msUntil)}</span>
            </button>
          ) : null}
        </div>
      </header>

      <div className="stage">
        <div className="stage-dock">
          <div className="tools" role="toolbar" aria-label="Globe controls">
            <button type="button" className="tool" onClick={onToggleSpin} aria-pressed={spin} title="Toggle rotation (Space)">
              {spin ? 'Pause' : 'Spin'}
            </button>
            <button type="button" className="tool icon" onClick={() => onZoom(-1)} aria-label="Zoom in" title="Zoom in">
              +
            </button>
            <button type="button" className="tool icon" onClick={() => onZoom(1)} aria-label="Zoom out" title="Zoom out">
              −
            </button>
            <button type="button" className="tool" onClick={onResetTilt} title="Re-center selected city">
              Center
            </button>
          </div>

          <div className="tools mode-pills" role="group" aria-label="Globe surface style">
            {(
              [
                ['earth', 'Living Earth'],
                ['sacred', 'Prayer Bands'],
                ['astrolabe', 'Astrolabe'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="tool"
                aria-pressed={surfaceMode === id}
                onClick={() => onSurfaceMode(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="tools layers-anchor">
            <button
              type="button"
              className="tool"
              aria-pressed={layersOpen}
              onClick={() => setLayersOpen((v) => !v)}
              title="Prayer colour layers: opacity & flow"
            >
              Layers ▾
            </button>
            {layersOpen ? (
              <div className="layers-pop" role="dialog" aria-label="Prayer colour layers">
                <p className="eyebrow">Prayer colour layers</p>
                <LayerControls
                  bandOpacity={bandOpacity}
                  onBandOpacity={onBandOpacity}
                  flowOn={flowOn}
                  onFlowOn={onFlowOn}
                  flow={flow}
                  onFlow={onFlow}
                />
              </div>
            ) : null}
          </div>

          <div className="tools">
            <button
              type="button"
              className="tool"
              aria-pressed={layers.qiblaArc}
              onClick={() => onToggleLayer('qiblaArc')}
              title="Toggle 3D Qibla geodesic arc (Q)"
            >
              Qibla Arc
            </button>
            <button
              type="button"
              className="tool"
              aria-pressed={layers.adhanWaves}
              onClick={() => onToggleLayer('adhanWaves')}
              title="Toggle glowing real-time Adhan wavefronts (W)"
            >
              Waves
            </button>
            <button
              type="button"
              className="tool"
              aria-pressed={chronosOpen || !isLive}
              onClick={onToggleChronos}
              title="Open Time & Season Scrubber (T)"
            >
              {isLive ? 'Time Travel' : 'Time Shift ●'}
            </button>
            <button
              type="button"
              className="tool"
              aria-pressed={soundOn}
              onClick={onToggleSound}
              title="Toggle contemplative harmonic soundscape (M)"
            >
              {soundOn ? 'Sound ●' : 'Sound'}
            </button>
            <button
              type="button"
              className="tool"
              onClick={onToggleZen}
              title="Enter distraction-free Zen view (Z)"
            >
              Zen
            </button>
            <button
              type="button"
              className="tool is-gold"
              onClick={onOpenMasjid}
              title="Full-screen mosque dashboard for a TV (D)"
            >
              Masjid TV
            </button>
            <button
              type="button"
              className="tool icon"
              aria-pressed={shortcutsOpen}
              onClick={onToggleShortcuts}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              ?
            </button>
          </div>
        </div>
      </div>

      <aside className="panel" style={{ '--period': period.color } as CSSProperties}>
        <button type="button" className="collapse-chip panel-collapse" onClick={() => onToggleChrome('panel')} title="Collapse inspector (I)">
          ›
        </button>
        <div className="panel-header">
          <div className="panel-place">
            <div className="date-row">
              <p className="eyebrow">{formatDay(now, schedule.timeZone)}</p>
              {hijri ? <p className="hijri-date">{hijri}</p> : null}
            </div>
            <div className="place-title-row">
              <div>
                <h2>{selected.name}</h2>
                {selected.arabic ? (
                  <p className="place-arabic" lang="ar">
                    {selected.arabic}
                  </p>
                ) : null}
              </div>
              <div className="place-actions">
                {!selected.id.startsWith('pin-') && selected.id !== 'here' ? (
                  <button
                    type="button"
                    className={`icon-chip ${isSaved ? 'is-saved' : ''}`}
                    onClick={() => onToggleSave(selected.id)}
                    aria-pressed={isSaved}
                    title={isSaved ? 'Remove from saved places' : 'Save place'}
                  >
                    {isSaved ? '★' : '☆'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="icon-chip"
                  onClick={onLocate}
                  title="Use my current location"
                >
                  ◎
                </button>
                <button
                  type="button"
                  className="icon-chip"
                  onClick={onShare}
                  title="Copy shareable link to this place"
                >
                  {copiedShare ? '✓' : '↗'}
                </button>
              </div>
            </div>
            <p className="place-meta">
              {selected.region}
              <span aria-hidden="true"> · </span>
              {formatCoordinates(selected.lat, selected.lng)}
            </p>
            {locateError ? <p className="locate-error">{locateError}</p> : null}
          </div>

          <div className="clock-strip">
            <div>
              <p className="clock">{formatClock(now, schedule.timeZone, use12Hour)}</p>
              <p className="zone">
                {formatZone(now, schedule.timeZone)}
                {schedule.estimatedZone ? ' · solar est.' : ''}
                {!isLive ? ' · simulated' : ''}
              </p>
            </div>
            <button
              type="button"
              className="unit-toggle"
              onClick={onToggle12Hour}
              title="Switch between 24-hour and 12-hour clock"
            >
              {use12Hour ? '12H' : '24H'}
            </button>
          </div>
        </div>

        {/* Panel Navigation Tabs */}
        <div className="panel-tabs" role="tablist" aria-label="Inspector sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'schedule'}
            onClick={() => setTab('schedule')}
          >
            Schedule
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sky'}
            onClick={() => setTab('sky')}
          >
            Sky & Qibla
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'configure'}
            onClick={() => setTab('configure')}
          >
            Configure
          </button>
        </div>

        {tab === 'schedule' ? (
          <div className="panel-body">
            <div className="current">
              <div className="current-head">
                <div>
                  <p className="eyebrow">
                    {schedule.sunnah.inLastThird ? 'Last Third · Tahajjud Window' : 'Active Period'}
                  </p>
                  <p className="current-name">{period.label}</p>
                </div>
                <div className="current-right">
                  <p className="current-arabic" lang="ar">
                    {period.arabic}
                  </p>
                  <span className="rakah-pill">{period.rakah}</span>
                </div>
              </div>
              <p className="current-detail">
                {schedule.beforeDawn ? 'Night prayer remains in until true dawn (Fajr).' : period.detail}
              </p>
              <p className="countdown">
                <span>{next.label} begins in</span>
                <strong>{formatCountdown(schedule.nextAt - now.getTime())}</strong>
              </p>
              <div className="progress" aria-hidden="true">
                <span style={{ width: `${progress * 100}%` }} />
              </div>
            </div>

            <ol className="times">
              {PERIOD_LIST.map((item) => {
                const active = !schedule.beforeDawn && schedule.current === item.id
                const upcoming = schedule.next === item.id
                const locked = lockedHighlight === item.id
                return (
                  <li
                    key={item.id}
                    className={`${active ? 'is-active' : ''} ${upcoming ? 'is-next' : ''} ${locked ? 'is-locked' : ''}`}
                    style={{ '--swatch': item.color } as CSSProperties}
                    onMouseEnter={() => onHoverHighlight(item.id)}
                    onMouseLeave={() => onHoverHighlight(null)}
                    onClick={() => onLockHighlight(item.id)}
                    title="Click to isolate this prayer band on the globe"
                  >
                    <span className="swatch" aria-hidden="true" />
                    <span className="t-name">
                      {item.label}
                      <small lang="ar">{item.arabic}</small>
                    </span>
                    <span className="t-note">
                      {active ? 'now' : upcoming ? 'next' : item.id === 'sunrise' ? 'horizon' : ''}
                    </span>
                    <span className="t-hour">
                      {formatTime(schedule.times[item.id], schedule.timeZone, use12Hour)}
                    </span>
                  </li>
                )
              })}
            </ol>

            {/* Sunnah & Nocturnal Sacred Windows */}
            <div className="sunnah-box">
              <p className="eyebrow">Sacred Windows</p>
              <div className="sunnah-grid">
                <div>
                  <span>Duha</span>
                  <strong>{formatTime(schedule.sunnah.duhaStart, schedule.timeZone, use12Hour)}</strong>
                </div>
                <div>
                  <span>Midnight</span>
                  <strong>{formatTime(schedule.sunnah.middleOfTheNight, schedule.timeZone, use12Hour)}</strong>
                </div>
                <div className={schedule.sunnah.inLastThird ? 'is-glowing' : ''}>
                  <span>Last Third</span>
                  <strong>{formatTime(schedule.sunnah.lastThirdOfTheNight, schedule.timeZone, use12Hour)}</strong>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'sky' ? (
          <div className="panel-body">
            <div className="astrolabe-card">
              <QiblaAstrolabe
                bearing={schedule.qibla}
                atKaaba={schedule.atKaaba}
                accentColor={period.color}
              />
              <div className="astrolabe-copy">
                <p className="eyebrow">Great-Circle Qibla</p>
                <p className="qibla-big">
                  {schedule.atKaaba
                    ? 'At Al-Kaaba'
                    : `${Math.round(((schedule.qibla % 360) + 360) % 360)}° ${compassPoint(schedule.qibla)}`}
                </p>
                <p className="qibla-distance">
                  {schedule.atKaaba
                    ? 'Sacred Sanctuary · Makkah'
                    : `${Math.round(schedule.distanceToKaabaKm).toLocaleString()} km to Makkah`}
                </p>
                {!schedule.atKaaba ? (
                  <button type="button" className="mini-action" onClick={onFaceKaaba}>
                    Turn Globe to Kaaba →
                  </button>
                ) : null}
              </div>
            </div>

            <SolarHorizonChart
              place={selected}
              now={now}
              schedule={schedule}
              onScrubFraction={onScrubFraction}
            />

            <div className="lunar-card">
              <MoonDisc lunar={lunar} />
              <div className="lunar-copy">
                <div className="lunar-head">
                  <strong>{lunar.name}</strong>
                  <span lang="ar">{lunar.arabic}</span>
                </div>
                <p>
                  {(lunar.illumination * 100).toFixed(0)}% illuminated · Lunar age {lunar.ageDays.toFixed(1)}d
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'configure' ? (
          <div className="panel-body settings">
            <p className="settings-section">Calculation</p>
            <label className="field">
              <span>Calculation Authority</span>
              <select value={method} onChange={(event) => onMethod(event.target.value as MethodId)}>
                {METHOD_OPTIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <small>{methodInfo?.detail}</small>
            </label>

            <div className="field">
              <span>Asr Shadow School</span>
              <div className="segmented" role="group" aria-label="Asr school">
                <button
                  type="button"
                  aria-pressed={madhab === 'shafi'}
                  onClick={() => onMadhab('shafi')}
                >
                  Standard (1×)
                </button>
                <button
                  type="button"
                  aria-pressed={madhab === 'hanafi'}
                  onClick={() => onMadhab('hanafi')}
                >
                  Hanafi (2×)
                </button>
              </div>
              {method === 'Karachi' && madhab === 'shafi' ? (
                <small>Note: Karachi timetables commonly pair with Hanafi Asr.</small>
              ) : null}
            </div>

            <label className="field">
              <span>High-Latitude Rule</span>
              <select value={highLat} onChange={(event) => onHighLat(event.target.value as HighLatId)}>
                {HIGH_LAT_OPTIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <small>{highLatInfo?.detail}</small>
            </label>

            <p className="settings-section">Globe style</p>
            <div className="field">
              <span>Surface</span>
              <div className="segmented" role="group" aria-label="Globe surface style">
                {(
                  [
                    ['earth', 'Living Earth'],
                    ['sacred', 'Prayer Bands'],
                    ['astrolabe', 'Astrolabe'],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={surfaceMode === id} onClick={() => onSurfaceMode(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span>Prayer colour layers</span>
              <LayerControls
                bandOpacity={bandOpacity}
                onBandOpacity={onBandOpacity}
                flowOn={flowOn}
                onFlowOn={onFlowOn}
                flow={flow}
                onFlow={onFlow}
              />
            </div>

            <p className="settings-section">Layers</p>
            <div className="field">
              <span>3D Observatory Layers</span>
              <div className="layer-toggles">
                {(
                  [
                    ['cityLights', '37k City Lights (prayer-colored)'],
                    ['ripples', 'Adhan Ripples from Great Cities'],
                    ['adhanWaves', 'Live Adhan Wavefront Curves'],
                    ['clouds', 'Living Clouds'],
                    ['sky', 'Sun, Moon & Milky Way'],
                    ['qiblaArc', '3D Qibla Geodesic Arc'],
                    ['cities', 'Curated City Beacons'],
                    ['graticule', 'Coordinate Graticule & Tropics'],
                    ['subsolar', 'Subsolar Zenith Marker'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className="layer-row"
                    aria-pressed={layers[key]}
                    onClick={() => onToggleLayer(key)}
                  >
                    <span>{label}</span>
                    <span className="layer-indicator">{layers[key] ? 'On' : 'Off'}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'configure' ? (
          <div className="panel-body settings settings-tail">
            <p className="settings-section">Interface</p>
            <div className="field">
              <span>Show on screen</span>
              <div className="layer-toggles">
                {(
                  [
                    ['brand', 'Header & world pulse'],
                    ['dock', 'Controls & city dock'],
                    ['panel', 'Inspector panel'],
                  ] as const
                ).map(([key, label]) => (
                  <button key={key} type="button" className="layer-row" aria-pressed={chrome[key]} onClick={() => onToggleChrome(key)}>
                    <span>{label}</span>
                    <span className="layer-indicator">{chrome[key] ? 'On' : 'Off'}</span>
                  </button>
                ))}
                <button type="button" className="layer-row" aria-pressed={spin} onClick={onToggleSpin}>
                  <span>Auto-rotate globe</span>
                  <span className="layer-indicator">{spin ? 'On' : 'Off'}</span>
                </button>
                <button type="button" className="layer-row" aria-pressed={use12Hour} onClick={onToggle12Hour}>
                  <span>12-hour clock</span>
                  <span className="layer-indicator">{use12Hour ? 'On' : 'Off'}</span>
                </button>
                <button type="button" className="layer-row" aria-pressed={soundOn} onClick={onToggleSound}>
                  <span>Contemplative soundscape</span>
                  <span className="layer-indicator">{soundOn ? 'On' : 'Off'}</span>
                </button>
              </div>
            </div>

            <p className="settings-section">Masjid TV</p>
            <div className="field">
              <span>A full-screen dashboard for the prayer hall: iqamah times, Jumu'ah, silence-phones screen, world feed.</span>
              <button type="button" className="mini-action" onClick={onOpenMasjid}>
                Open Masjid TV display
              </button>
              <small>Tip: bookmark <code>?display=masjid</code> on the mosque TV.</small>
            </div>
          </div>
        ) : null}

        <p className="fine">
          Astronomical calculation. Local mosque congregation times may vary by a few minutes.
        </p>
      </aside>

      <div className="bottom-stack">
        <button type="button" className="collapse-chip dock-collapse" onClick={() => onToggleChrome('dock')} title="Hide dock (B)">
          ⌄
        </button>
        {chronosOpen || !isLive ? (
          <ChronosBar
            now={now}
            isLive={isLive}
            warp={warp}
            schedule={schedule}
            use12Hour={use12Hour}
            onScrubFraction={onScrubFraction}
            onShiftDays={onShiftDays}
            onJumpDate={onJumpDate}
            onJumpPreset={onJumpPreset}
            onSetWarp={onSetWarp}
            onReturnLive={onReturnLive}
          />
        ) : null}

        <div className="legend" role="list">
          {PERIOD_LIST.map((item) => {
            const active = highlight === item.id
            const locked = lockedHighlight === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="listitem"
                className={`${active ? 'is-on' : ''} ${locked ? 'is-locked' : ''}`}
                style={{ '--swatch': item.color } as CSSProperties}
                onMouseEnter={() => onHoverHighlight(item.id)}
                onMouseLeave={() => onHoverHighlight(null)}
                onClick={() => onLockHighlight(item.id)}
              >
                <span className="swatch" aria-hidden="true" />
                {item.label}
                <span className="legend-count">{pulse.counts[item.id]}</span>
              </button>
            )
          })}
          <p className="ring-key">
            <span className="ring-sample" aria-hidden="true" />
            Solar Horizon
          </p>
        </div>

        <div className="cities-dock">
          <div className="cities-filter-row">
            <label className="search">
              <span className="sr">Find a city</span>
              <input
                ref={searchInputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={world ? `Search ${world.count.toLocaleString()} cities… (/)` : 'Search cities… (/)'}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <div className="region-tabs" role="tablist" aria-label="Filter cities by region">
              {REGION_TABS.map((rt) => (
                <button
                  key={rt.id}
                  type="button"
                  role="tab"
                  aria-selected={regionGroup === rt.id}
                  onClick={() => setRegionGroup(rt.id)}
                >
                  {rt.id === 'saved' ? `Saved (${savedIds.size})` : rt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rail">
            {cities.length === 0 && worldMatches.length === 0 ? (
              <p className="empty">
                {regionGroup === 'saved'
                  ? 'Star any city in the inspector (☆) to pin it here.'
                  : 'No city matches your search.'}
              </p>
            ) : null}
            {cities.map((city) => {
              const cityPeriod = pulse.periodsByCity[city.id] ?? 'isha'
              return (
                <button
                  key={city.id}
                  id={`city-${city.id}`}
                  type="button"
                  className={city.id === selected.id ? 'is-on' : ''}
                  style={{ '--swatch': PERIODS[cityPeriod].color } as CSSProperties}
                  onClick={() => onSelect(city)}
                >
                  <span className="rail-dot" aria-hidden="true" />
                  {city.name}
                </button>
              )
            })}
            {worldMatches.map((city) => (
              <button
                key={city.id}
                id={`city-${city.id}`}
                type="button"
                className={`is-world ${city.id === selected.id ? 'is-on' : ''}`}
                onClick={() => onSelect(city)}
                title={`${city.name}, ${city.region}`}
              >
                <span className="rail-dot" aria-hidden="true" />
                {city.name}
                <small>{city.region}</small>
              </button>
            ))}
          </div>
        </div>
      </div>

      {shortcutsOpen ? (
        <div className="modal-backdrop" onClick={onToggleShortcuts}>
          <div
            className="shortcuts-modal"
            role="dialog"
            aria-label="Keyboard shortcuts"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shortcuts-head">
              <h3>Observatory Shortcuts</h3>
              <button type="button" className="icon-chip" onClick={onToggleShortcuts}>
                ✕
              </button>
            </div>
            <dl className="shortcuts-list">
              <div><dt><kbd>Space</kbd></dt><dd>Pause or resume globe spin</dd></div>
              <div><dt><kbd>/</kbd></dt><dd>Search world cities</dd></div>
              <div><dt><kbd>Q</kbd></dt><dd>Toggle 3D Qibla geodesic arc</dd></div>
              <div><dt><kbd>W</kbd></dt><dd>Toggle live Adhan wavefronts</dd></div>
              <div><dt><kbd>T</kbd></dt><dd>Open Time & Season scrubber</dd></div>
              <div><dt><kbd>L</kbd></dt><dd>Return immediately to Live Earth</dd></div>
              <div><dt><kbd>M</kbd></dt><dd>Toggle contemplative soundscape</dd></div>
              <div><dt><kbd>Z</kbd></dt><dd>Toggle Cinema / Zen mode</dd></div>
              <div><dt><kbd>D</kbd></dt><dd>Masjid TV dashboard</dd></div>
              <div><dt><kbd>H</kbd></dt><dd>Hide / show all interface</dd></div>
              <div><dt><kbd>I</kbd> · <kbd>B</kbd></dt><dd>Toggle inspector · dock</dd></div>
              <div><dt><kbd>O</kbd></dt><dd>Every system in its orbit</dd></div>
              <div><dt>Scroll</dt><dd>Zoom out to the Moon and Sun</dd></div>
              <div><dt><kbd>1</kbd>–<kbd>6</kbd></dt><dd>Isolate Fajr through Isha band</dd></div>
            </dl>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function StarMark() {
  return (
    <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.5" />
      <rect
        x="13"
        y="13"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.9"
        opacity="0.45"
      />
      <rect
        x="13"
        y="13"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.9"
        opacity="0.45"
        transform="rotate(45 24 24)"
      />
      <path
        d="M24 8.5 26.4 20.2 38 24 26.4 27.8 24 39.5 21.6 27.8 10 24 21.6 20.2Z"
        fill="currentColor"
      />
    </svg>
  )
}
