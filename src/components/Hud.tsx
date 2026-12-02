import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { GlobeLayers, GlobeSurfaceMode, LandDots } from '../globe/PrayerGlobe'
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
import { Icon, NobleMark } from './Icons'
import { soundscape } from '../lib/soundscape'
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
  chimesOn: boolean
  onChimes: (on: boolean) => void
  landDots: LandDots
  onLandDots: (patch: Partial<LandDots>) => void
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
  chimesOn,
  onChimes,
  landDots,
  onLandDots,
}: HudProps) {
  const [layersOpen, setLayersOpen] = useState(false)
  const [soundOpen, setSoundOpen] = useState(false)
  const [volume, setVolume] = useState(() => soundscape.getVolume())
  const [athanPlaying, setAthanPlaying] = useState(false)
  useEffect(() => soundscape.onAthanChange(setAthanPlaying), [])
  const [headerCompact, setHeaderCompact] = useState(false)
  const [citiesOpen, setCitiesOpen] = useState(() => !window.matchMedia('(max-width: 760px)').matches)
  /** Mobile bottom sheet: peek (current prayer) -> half -> full */
  const [sheet, setSheet] = useState<'peek' | 'half' | 'full'>('peek')
  const sheetDrag = useRef<{ y: number } | null>(null)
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
          <button type="button" className="btn-icon" onClick={onToggleSpin} aria-pressed={spin} aria-label="Rotation">
            <Icon name={spin ? 'pause' : 'rotate'} />
          </button>
          <button type="button" className="btn-icon" onClick={onToggleSound} aria-pressed={soundOn} aria-label="Sound">
            <Icon name={soundOn ? 'sound' : 'mute'} />
          </button>
          <button type="button" className="btn btn-gold" onClick={onToggleZen}>
            <Icon name="shrink" size={16} />
            <span>Exit Zen</span>
          </button>
        </div>
      </div>
    )
  }

  const anyChrome = chrome.brand || chrome.panel || chrome.dock

  return (
    <div className={`ui ${chrome.brand ? '' : 'hide-brand'} ${chrome.panel ? '' : 'hide-panel'} ${chrome.dock ? '' : 'hide-dock'}`}>
      <nav className="chrome-bar" aria-label="Show or hide interface">
        <button type="button" className="btn-icon sm" aria-pressed={chrome.brand} onClick={() => onToggleChrome('brand')} aria-label="Header" data-tip="Header">
          <Icon name="header" size={16} />
        </button>
        <button type="button" className="btn-icon sm" aria-pressed={chrome.dock} onClick={() => onToggleChrome('dock')} aria-label="Dock" data-tip="Dock · B">
          <Icon name="dock" size={16} />
        </button>
        <button type="button" className="btn-icon sm" aria-pressed={chrome.panel} onClick={() => onToggleChrome('panel')} aria-label="Inspector" data-tip="Inspector · I">
          <Icon name="panel" size={16} />
        </button>
        <span className="chrome-sep" />
        <button type="button" className="btn-icon sm" onClick={() => onToggleChrome('all')} aria-label={anyChrome ? 'Hide all' : 'Show all'} data-tip={anyChrome ? 'Clean screen · H' : 'Show all · H'}>
          <Icon name={anyChrome ? 'eyeOff' : 'eye'} size={16} />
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
          <Icon name="chevronLeft" size={16} className="panel-tab-chev" />
        </button>
      ) : null}

      {orbitsOpen ? <OrbitsCard onClose={onToggleOrbits} /> : null}

      <header className={`brand ${headerCompact ? 'is-compact' : ''}`}>
        <div className="brand-card">
          <div className="brand-row">
            <NobleMark size={42} className="brand-mark" />
            <div className="brand-titles">
              <p className="eyebrow">Noble Salah · Living Globe</p>
              <h1>
                Salah <span lang="ar">الصلاة</span>
              </h1>
            </div>
            <div className="brand-tools">
              <button
                type="button"
                className="btn-icon sm"
                onClick={() => setHeaderCompact((v) => !v)}
                aria-label={headerCompact ? 'Expand header' : 'Compact header'}
                title={headerCompact ? 'Expand header' : 'Compact header'}
              >
                <Icon name={headerCompact ? 'chevronDown' : 'chevronUp'} size={16} />
              </button>
              <button
                type="button"
                className="btn-icon sm"
                onClick={() => onToggleChrome('brand')}
                aria-label="Hide header"
                title="Hide header"
              >
                <Icon name="close" size={15} />
              </button>
            </div>
          </div>

          {!headerCompact ? (
            <>
              <div className="pulse-strip" aria-label="Share of the world's urban population in each prayer">
                <div className="pulse-bar">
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
                <div className="pulse-legend">
                  {PERIOD_LIST.filter((p) => p.id !== 'sunrise').map((p) => (
                    <span key={p.id} style={{ '--swatch': p.color } as CSSProperties}>
                      <i />
                      {p.label}
                      <b>{worldPulse ? formatPopulation(worldPulse.popCounts[p.id]) : pulse.counts[p.id]}</b>
                    </span>
                  ))}
                </div>
              </div>

              <div className="live-feed">
                {nowCalling ? (
                  <button
                    type="button"
                    className="feed-row is-live"
                    onClick={() => onSelect(nowCalling.place)}
                    title="The adhan has just begun here: fly to it"
                    style={{ '--swatch': PERIODS[nowCalling.period].color } as CSSProperties}
                  >
                    <span className="live-dot" />
                    <span className="feed-kicker">Calling now</span>
                    <strong>{PERIODS[nowCalling.period].label}</strong>
                    <span className="feed-place">
                      {nowCalling.place.name}
                      <small>{nowCalling.place.region}</small>
                    </span>
                    <span className="feed-time">{formatAgo(nowCalling.minutes)}</span>
                    <Icon name="arrowRight" size={14} className="feed-go" />
                  </button>
                ) : null}
                {nextWorld ? (
                  <button
                    type="button"
                    className="feed-row"
                    onClick={() => onSelect(nextWorld.place)}
                    title="Fly to the next great city to hear the adhan"
                    style={{ '--swatch': PERIODS[nextWorld.period].color } as CSSProperties}
                  >
                    <span className="next-dot" />
                    <span className="feed-kicker">Next call</span>
                    <strong>{PERIODS[nextWorld.period].label}</strong>
                    <span className="feed-place">
                      {nextWorld.place.name}
                      <small>{nextWorld.place.region}</small>
                    </span>
                    <span className="feed-time">{formatIn(nextWorld.minutes)}</span>
                    <Icon name="arrowRight" size={14} className="feed-go" />
                  </button>
                ) : nextGlobal ? (
                  <button
                    type="button"
                    className="feed-row"
                    onClick={() => onSelect(nextGlobal.place)}
                    style={{ '--swatch': PERIODS[nextGlobal.period].color } as CSSProperties}
                  >
                    <span className="next-dot" />
                    <span className="feed-kicker">Next call</span>
                    <strong>{PERIODS[nextGlobal.period].label}</strong>
                    <span className="feed-place">{nextGlobal.place.name}</span>
                    <span className="feed-time">{formatShortCountdown(nextGlobal.msUntil)}</span>
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <p className="brand-compact-line">
              {nowCalling ? (
                <>
                  <span className="live-dot" style={{ '--swatch': PERIODS[nowCalling.period].color } as CSSProperties} />
                  {PERIODS[nowCalling.period].label} now in {nowCalling.place.name}
                </>
              ) : (
                `${worldPulse ? worldPulse.totalCities.toLocaleString() : ''} cities, live`
              )}
            </p>
          )}
        </div>
      </header>

      <aside className={`panel sheet-${sheet}`} style={{ '--period': period.color } as CSSProperties}>
        <button
          type="button"
          className="sheet-handle"
          aria-label={sheet === 'full' ? 'Collapse details' : 'Expand details'}
          onClick={() => setSheet((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'))}
          onPointerDown={(e) => {
            sheetDrag.current = { y: e.clientY }
          }}
          onPointerUp={(e) => {
            const start = sheetDrag.current
            sheetDrag.current = null
            if (!start) return
            const dy = e.clientY - start.y
            if (Math.abs(dy) < 24) return
            e.preventDefault()
            setSheet((s) => (dy < 0 ? (s === 'peek' ? 'half' : 'full') : s === 'full' ? 'half' : 'peek'))
          }}
        >
          <span />
        </button>
        <button type="button" className="btn-icon sm panel-collapse" onClick={() => onToggleChrome('panel')} aria-label="Collapse inspector" data-tip="Collapse · I">
          <Icon name="chevronRight" size={16} />
        </button>
        <button
          type="button"
          className="sheet-peek-row"
          style={{ '--period': period.color } as CSSProperties}
          onClick={() => setSheet((v) => (v === 'peek' ? 'half' : 'peek'))}
        >
          <span className="swatch" style={{ '--swatch': period.color } as CSSProperties} />
          <strong>{period.label}</strong>
          <span className="peek-ar" lang="ar">
            {period.arabic}
          </span>
          <span className="peek-next">
            {next.label} in <b>{formatShortCountdown(schedule.nextAt - now.getTime())}</b>
          </span>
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
                    <Icon name={isSaved ? 'starFill' : 'star'} size={16} />
                  </button>
                ) : null}
                <button
                  type="button"
                  className="icon-chip"
                  onClick={onLocate}
                  title="Use my current location"
                  aria-label="Use my current location"
                >
                  <Icon name="locate" size={16} />
                </button>
                <button
                  type="button"
                  className="icon-chip"
                  onClick={onShare}
                  title="Copy shareable link to this place"
                  aria-label="Share"
                >
                  {copiedShare ? <span className="copied">✓</span> : <Icon name="share" size={16} />}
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
                landDots={landDots}
                onLandDots={onLandDots}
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

      <div className={`bottom-stack ${citiesOpen ? '' : 'cities-closed'}`}>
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

        <div className="dock" role="toolbar" aria-label="Globe controls">
          <div className="btn-group">
            <button type="button" className="btn-icon" onClick={onToggleSpin} aria-pressed={spin} aria-label={spin ? 'Pause rotation' : 'Rotate globe'} data-tip={spin ? 'Pause rotation · Space' : 'Rotate · Space'}>
              <Icon name={spin ? 'pause' : 'rotate'} />
            </button>
            <button type="button" className="btn-icon" onClick={() => onZoom(-1)} aria-label="Zoom in" data-tip="Zoom in">
              <Icon name="plus" />
            </button>
            <button type="button" className="btn-icon" onClick={() => onZoom(1)} aria-label="Zoom out" data-tip="Zoom out · to the Moon">
              <Icon name="minus" />
            </button>
            <button type="button" className="btn-icon" onClick={onResetTilt} aria-label="Re-centre" data-tip="Re-centre on city">
              <Icon name="focus" />
            </button>
          </div>

          <div className="btn-group segmented" role="group" aria-label="Globe surface style">
            {(
              [
                ['earth', 'Earth', 'globe'],
                ['sacred', 'Bands', 'waves'],
                ['astrolabe', 'Astrolabe', 'orbit'],
              ] as const
            ).map(([id, label, icon]) => (
              <button key={id} type="button" className="btn-seg" aria-pressed={surfaceMode === id} onClick={() => onSurfaceMode(id)} data-tip={label}>
                <Icon name={icon} size={16} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="btn-group layers-anchor">
            <button
              type="button"
              className="btn-icon"
              aria-pressed={layersOpen}
              onClick={() => setLayersOpen((v) => !v)}
              aria-label="Prayer colour layers"
              data-tip="Colour layers"
            >
              <Icon name="layers" />
            </button>
            <button type="button" className="btn-icon" aria-pressed={layers.qiblaArc} onClick={() => onToggleLayer('qiblaArc')} aria-label="Qibla arc" data-tip="Qibla arc · Q">
              <Icon name="qibla" />
            </button>
            <button type="button" className="btn-icon" aria-pressed={layers.adhanWaves} onClick={() => onToggleLayer('adhanWaves')} aria-label="Adhan wavefronts" data-tip="Adhan wavefronts · W">
              <Icon name="waves" />
            </button>
            {layersOpen ? (
              <div className="layers-pop" role="dialog" aria-label="Prayer colour layers">
                <div className="pop-head">
                  <p className="eyebrow">Prayer colour layers</p>
                  <button type="button" className="btn-icon sm" onClick={() => setLayersOpen(false)} aria-label="Close">
                    <Icon name="close" size={14} />
                  </button>
                </div>
                <LayerControls
                  bandOpacity={bandOpacity}
                  onBandOpacity={onBandOpacity}
                  flowOn={flowOn}
                  onFlowOn={onFlowOn}
                  flow={flow}
                  onFlow={onFlow}
                  landDots={landDots}
                  onLandDots={onLandDots}
                />
              </div>
            ) : null}
          </div>

          <div className="btn-group">
            <button type="button" className="btn-icon" aria-pressed={chronosOpen || !isLive} onClick={onToggleChronos} aria-label="Time travel" data-tip={isLive ? 'Time travel · T' : 'Time shifted · T'}>
              <Icon name="time" />
              {!isLive ? <span className="btn-badge" /> : null}
            </button>
            <button type="button" className="btn-icon" aria-pressed={orbitsOpen} onClick={onToggleOrbits} aria-label="Orbits" data-tip="Kullun fī falak · O">
              <Icon name="orbit" />
            </button>
            <span className="sound-anchor">
              <button
                type="button"
                className="btn-icon"
                aria-pressed={soundOn || soundOpen}
                onClick={() => setSoundOpen((v) => !v)}
                aria-label="Sound"
                data-tip="Sound · M"
              >
                <Icon name={soundOn || athanPlaying ? 'sound' : 'mute'} />
                {soundOn ? <span className="btn-eq" aria-hidden="true"><i /><i /><i /></span> : null}
              </button>
              {soundOpen ? (
                <div className="layers-pop sound-pop" role="dialog" aria-label="Sound">
                  <div className="pop-head">
                    <p className="eyebrow">Sound</p>
                    <button type="button" className="btn-icon sm" onClick={() => setSoundOpen(false)} aria-label="Close">
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                  <div className="flow-row">
                    <button type="button" className="switch" role="switch" aria-checked={soundOn} onClick={onToggleSound}>
                      <span className="switch-knob" />
                    </button>
                    <span className="opacity-name">
                      Ambience <small>tuned to {period.label}</small>
                    </span>
                  </div>
                  <div className="flow-row">
                    <button type="button" className="switch" role="switch" aria-checked={chimesOn} onClick={() => onChimes(!chimesOn)}>
                      <span className="switch-knob" />
                    </button>
                    <span className="opacity-name">
                      Adhan chimes <small>a bell as great cities begin the adhan</small>
                    </span>
                  </div>
                  <label className="opacity-row">
                    <Icon name="sound" size={15} />
                    <span className="opacity-name">Volume</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(volume * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100
                        setVolume(v)
                        soundscape.setVolume(v)
                      }}
                      aria-label="Volume"
                    />
                    <span className="opacity-val">{Math.round(volume * 100)}%</span>
                  </label>
                  <div className="athan-row">
                    <button
                      type="button"
                      className={`btn ${athanPlaying ? 'is-playing' : ''}`}
                      onClick={() => (athanPlaying ? soundscape.stopAthan() : void soundscape.playAthan(false))}
                    >
                      <Icon name={athanPlaying ? 'pause' : 'play'} size={15} />
                      <span>{athanPlaying ? 'Stop athan' : 'Play athan'}</span>
                    </button>
                    <button type="button" className="btn" onClick={() => void soundscape.playAthan(true)} disabled={athanPlaying}>
                      <Icon name="moon" size={15} />
                      <span>Fajr athan</span>
                    </button>
                  </div>
                  <p className="layers-hint">Recordings from Noble Salah. On the Masjid TV they can play at each adhan.</p>
                </div>
              ) : null}
            </span>
            <button type="button" className="btn-icon" onClick={onToggleZen} aria-label="Zen view" data-tip="Zen view · Z">
              <Icon name="zen" />
            </button>
            <button type="button" className="btn-icon" aria-pressed={shortcutsOpen} onClick={onToggleShortcuts} aria-label="Keyboard shortcuts" data-tip="Shortcuts · ?">
              <Icon name="keyboard" />
            </button>
          </div>

          <button type="button" className="btn btn-gold" onClick={onOpenMasjid} data-tip="Mosque TV dashboard · D">
            <Icon name="tv" size={17} />
            <span>Masjid TV</span>
          </button>

          <button
            type="button"
            className="btn-icon dock-hide"
            onClick={() => onToggleChrome('dock')}
            aria-label="Hide dock"
            data-tip="Hide dock · B"
          >
            <Icon name="chevronDown" />
          </button>
        </div>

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
                <span className="legend-count">
                  {worldPulse ? worldPulse.cityCounts[item.id].toLocaleString() : pulse.counts[item.id]}
                </span>
              </button>
            )
          })}
          <button type="button" className="cities-toggle" onClick={() => setCitiesOpen((v) => !v)} aria-expanded={citiesOpen}>
            <Icon name="search" size={14} />
            Cities
            <Icon name={citiesOpen ? 'chevronDown' : 'chevronUp'} size={14} />
          </button>
        </div>

        {citiesOpen ? (
          <div className="cities-dock">
            <div className="cities-filter-row">
              <label className="search">
                <Icon name="search" size={16} className="search-icon" />
                <span className="sr">Find a city</span>
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={world ? `Search ${world.count.toLocaleString()} cities…` : 'Search cities…'}
                  autoComplete="off"
                  spellCheck={false}
                />
                <kbd>/</kbd>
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
                    ? 'Star any city in the inspector to pin it here.'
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
        ) : null}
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
