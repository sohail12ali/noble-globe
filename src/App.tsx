import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WarpSpeed } from './components/ChronosBar'
import { Hud } from './components/Hud'
import {
  DEFAULT_LAND_DOTS,
  DEFAULT_LAYERS,
  type LandDots,
  PrayerGlobe,
  type FlyTarget,
  type GlobeHandle,
  type GlobeLayers,
  type GlobeSurfaceMode,
  type RippleSource,
} from './globe/PrayerGlobe'
import { CITIES, nearestCity, type Place } from './lib/cities'
import { usePrayerField } from './lib/usePrayerField'
import {
  deviceTimeZone,
  grantedPosition,
  guessHomeCity,
  loadWorldCities,
  nearestWorldCity,
  worldPlace,
  type WorldCities,
} from './lib/worldCities'
import { computeWorldPulse, type WorldPulse } from './lib/worldPulse'
import { MasjidDisplay } from './tv/MasjidDisplay'
import { formatCoordinates } from './lib/geo'
import { PERIOD_IDS, type PeriodId } from './lib/periods'
import {
  getGlobalPulse,
  getSchedule,
  localMidnightMs,
  type HighLatId,
  type MadhabId,
  type MethodId,
} from './lib/prayer'
import { soundscape } from './lib/soundscape'

const STORAGE_KEY = 'noble-globe:v2:prefs'

type DisplayMode = 'explore' | 'masjid'

/** Which pieces of interface chrome are showing (each can be hidden / restored). */
export type Chrome = { brand: boolean; panel: boolean; dock: boolean }

function initialDisplay(): DisplayMode {
  try {
    const d = new URLSearchParams(window.location.search).get('display')
    return d === 'masjid' || d === 'tv' ? 'masjid' : 'explore'
  } catch {
    return 'explore'
  }
}

type StoredPrefs = {
  method?: MethodId
  madhab?: MadhabId
  highLat?: HighLatId
  use12Hour?: boolean
  surfaceMode?: GlobeSurfaceMode | 'observatory'
  layers?: Partial<GlobeLayers>
  saved?: string[]
  chrome?: Partial<Chrome>
  /** v2: softer 60% default */
  bandOpacity2?: number[]
  flow?: number
  flowOn?: boolean
  chimesOn?: boolean
  /** v3: dotted land became the default */
  landDots3?: Partial<LandDots>
  reflections?: boolean
}

function loadPrefs(): StoredPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as StoredPrefs
  } catch {
    return {}
  }
}

function resolveInitialPlace(): Place {
  try {
    const params = new URLSearchParams(window.location.search)
    const cityId = params.get('city')
    if (cityId) {
      const found = CITIES.find((c) => c.id === cityId)
      if (found) return found
    }
    const lat = Number(params.get('lat'))
    const lng = Number(params.get('lng'))
    if (Number.isFinite(lat) && Number.isFinite(lng) && (params.has('lat') || params.has('lng'))) {
      const clampedLat = Math.max(-89.5, Math.min(89.5, lat))
      const clampedLng = Math.max(-180, Math.min(180, lng))
      return (
        nearestCity(clampedLat, clampedLng, 120) ?? {
          id: `pin-${clampedLat.toFixed(2)}-${clampedLng.toFixed(2)}`,
          name: formatCoordinates(clampedLat, clampedLng),
          region: 'Shared coordinates',
          lat: clampedLat,
          lng: clampedLng,
          timeZone: null,
        }
      )
    }
  } catch {
    // Ignore malformed query params
  }
  // No place in the URL: best offline guess from the device time zone (refined once the atlas loads)
  const zone = deviceTimeZone()
  return CITIES.find((c) => c.timeZone === zone) ?? CITIES[0]
}

/** True when the URL names no place, so the app may pick the visitor's home city itself. */
function urlHasPlace() {
  try {
    const params = new URLSearchParams(window.location.search)
    const city = params.get('city')
    return (city != null && CITIES.some((c) => c.id === city)) || params.has('lat') || params.has('lng')
  } catch {
    return false
  }
}

export default function App() {
  const [initialPrefs] = useState(loadPrefs)
  const compact = useMedia('(max-width: 760px)')
  const phone = useMedia('(max-width: 760px)')
  const portrait = useMedia('(orientation: portrait)')
  const zoomRef = useRef<GlobeHandle | null>(null)

  const [method, setMethod] = useState<MethodId>(initialPrefs.method ?? 'MuslimWorldLeague')
  const [madhab, setMadhab] = useState<MadhabId>(initialPrefs.madhab ?? 'shafi')
  const [highLat, setHighLat] = useState<HighLatId>(initialPrefs.highLat ?? 'recommended')
  const [use12Hour, setUse12Hour] = useState<boolean>(initialPrefs.use12Hour ?? false)
  const [surfaceMode, setSurfaceMode] = useState<GlobeSurfaceMode>(() => {
    const stored = initialPrefs.surfaceMode
    return stored === 'sacred' || stored === 'astrolabe' ? stored : 'earth'
  })
  const [layers, setLayers] = useState<GlobeLayers>(() => ({ ...DEFAULT_LAYERS, ...initialPrefs.layers }))
  const [display, setDisplay] = useState<DisplayMode>(initialDisplay)
  const [world, setWorld] = useState<WorldCities | null>(null)
  const [flyTo, setFlyTo] = useState<FlyTarget | null>(null)
  const [chrome, setChrome] = useState<Chrome>(() => ({ brand: true, panel: true, dock: true, ...initialPrefs.chrome }))
  const [orbitsOpen, setOrbitsOpen] = useState(false)
  const [bandOpacity, setBandOpacity] = useState<number[]>(() =>
    Array.isArray(initialPrefs.bandOpacity2) && initialPrefs.bandOpacity2.length === 6
      ? initialPrefs.bandOpacity2
      : [0.6, 0.6, 0.6, 0.6, 0.6, 0.6],
  )
  const [flow, setFlow] = useState<number>(initialPrefs.flow ?? 0.6)
  // Flowing colour waves are opt-in (Configure -> Prayer colour layers)
  const [flowOn, setFlowOn] = useState<boolean>(initialPrefs.flowOn ?? false)
  const [chimesOn, setChimesOn] = useState<boolean>(initialPrefs.chimesOn ?? true)
  const [landDots, setLandDots] = useState<LandDots>(() => ({ ...DEFAULT_LAND_DOTS, ...initialPrefs.landDots3 }))
  const [reflectionsOn, setReflectionsOn] = useState<boolean>(initialPrefs.reflections ?? true)
  const [savedIds, setSavedIds] = useState<Set<string>>(
    () => new Set(initialPrefs.saved ?? ['makkah', 'madinah', 'jerusalem', 'istanbul']),
  )

  const [selected, setSelected] = useState<Place>(resolveInitialPlace)
  /** Cleared the moment the user picks a place themselves */
  const autoPlaceRef = useRef(!urlHasPlace())
  const [hoverHighlight, setHoverHighlight] = useState<PeriodId | null>(null)
  const [lockedHighlight, setLockedHighlight] = useState<PeriodId | null>(null)
  const [focusNonce, setFocusNonce] = useState(0)
  const [locateError, setLocateError] = useState<string | null>(null)
  const [copiedShare, setCopiedShare] = useState(false)
  const [soundOn, setSoundOn] = useState(false)
  const [zenMode, setZenMode] = useState(false)
  const [chronosOpen, setChronosOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [spin, setSpin] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  // Time Engine: supports live 1x clock AND smooth 60fps time-travel / seasonal scrubbing
  const [isLive, setIsLive] = useState(true)
  const [warp, setWarp] = useState<WarpSpeed>(1)
  const [now, setNow] = useState(() => new Date())
  const simMsRef = useRef(0)

  useEffect(() => {
    if (simMsRef.current === 0) {
      simMsRef.current = Date.now()
    }
    if (isLive && warp === 1) {
      const id = window.setInterval(() => {
        const t = Date.now()
        simMsRef.current = t
        setNow(new Date(t))
      }, 1000)
      return () => window.clearInterval(id)
    }

    if (warp === 0) return

    if (warp === 1) {
      const id = window.setInterval(() => {
        simMsRef.current += 1000
        setNow(new Date(simMsRef.current))
      }, 1000)
      return () => window.clearInterval(id)
    }

    let raf = 0
    let last = performance.now()
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000)
      last = t
      simMsRef.current += dt * warp * 1000
      setNow(new Date(simMsRef.current))
      raf = window.requestAnimationFrame(tick)
    }
    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [isLive, warp])

  // Persist user preferences
  useEffect(() => {
    try {
      const payload: StoredPrefs = {
        method,
        madhab,
        highLat,
        use12Hour,
        surfaceMode,
        layers,
        saved: [...savedIds],
        chrome,
        bandOpacity2: bandOpacity,
        flow,
        flowOn,
        chimesOn,
        landDots3: landDots,
        reflections: reflectionsOn,
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignore storage quota errors
    }
  }, [bandOpacity, chimesOn, chrome, landDots, reflectionsOn, flow, flowOn, highLat, layers, madhab, method, savedIds, surfaceMode, use12Hour])

  const schedule = useMemo(
    () => getSchedule(selected, now, method, madhab, highLat),
    [highLat, madhab, method, now, selected],
  )
  const activePeriod = schedule.current

  // Recompute global 60-city pulse every 15 simulated seconds (lightweight & fast)
  const pulseBucket = Math.floor(now.getTime() / 15_000)
  const pulse = useMemo(
    () => getGlobalPulse(CITIES, new Date(pulseBucket * 15_000), method, madhab, highLat),
    [highLat, madhab, method, pulseBucket],
  )

  // Shared prayer field + 37k-city atlas -> live world pulse and adhan ripples
  const field = usePrayerField(now, method, madhab, highLat)
  useEffect(() => {
    let alive = true
    loadWorldCities()
      .then((w) => {
        if (!alive) return
        setWorld(w)
        // Restore a shared atlas city link (?city=w-123)
        const cityParam = new URLSearchParams(window.location.search).get('city')
        const m = cityParam ? /^w-(\d+)$/.exec(cityParam) : null
        if (m && Number(m[1]) < w.count) {
          setSelected(worldPlace(w, Number(m[1])))
          setFocusNonce((v) => v + 1)
          return
        }
        if (!autoPlaceRef.current) return
        const home = guessHomeCity(w)
        if (home) {
          setSelected(home)
          setFocusNonce((v) => v + 1)
        }
        // Precise city only if location was already granted to this site (never prompts)
        void grantedPosition().then((pos) => {
          if (!pos || !alive || !autoPlaceRef.current) return
          const near = nearestWorldCity(w, pos.lat, pos.lng, 60)
          setSelected(
            near ?? {
              id: 'here',
              name: 'Your Location',
              region: 'Detected on this device',
              lat: pos.lat,
              lng: pos.lng,
              timeZone: deviceTimeZone(),
            },
          )
          setFocusNonce((v) => v + 1)
        })
      })
      .catch(() => {
        // The globe still works with the curated cities if the atlas fails to load
      })
    return () => {
      alive = false
    }
  }, [])

  const worldBucket = Math.floor(now.getTime() / 5_000)
  const worldPulse = useMemo<WorldPulse | null>(
    () => (world && field ? computeWorldPulse(world, field, worldBucket * 5_000) : null),
    [field, world, worldBucket],
  )

  const ripples = useMemo<RippleSource[]>(() => {
    if (!worldPulse) return []
    return worldPulse.recent.slice(0, 12).map((call) => ({
      lat: call.place.lat,
      lng: call.place.lng,
      period: call.period,
      strength: Math.max(0.25, 1 - call.minutes / 12) * Math.min(1, 0.45 + Math.log10(call.pop / 4e5) * 0.5),
    }))
  }, [worldPulse])

  /** Every display preference back to its default. Saved places are kept. */
  const resetDefaults = useCallback(() => {
    setMethod('MuslimWorldLeague')
    setMadhab('shafi')
    setHighLat('recommended')
    setUse12Hour(false)
    setSurfaceMode('earth')
    setLayers({ ...DEFAULT_LAYERS })
    setChrome({ brand: true, panel: true, dock: true })
    setBandOpacity([0.6, 0.6, 0.6, 0.6, 0.6, 0.6])
    setFlow(0.6)
    setFlowOn(false)
    setChimesOn(true)
    setLandDots({ ...DEFAULT_LAND_DOTS })
    setReflectionsOn(true)
    setSpin(true)
    setLockedHighlight(null)
    setZenMode(false)
    soundscape.setVolume(0.7)
    if (soundscape.isEnabled()) {
      soundscape.disable()
      setSoundOn(false)
    }
  }, [])

  const toggleChrome = useCallback((key: keyof Chrome | 'all') => {
    setChrome((prev) => {
      if (key === 'all') {
        const anyShown = prev.brand || prev.panel || prev.dock
        return { brand: !anyShown, panel: !anyShown, dock: !anyShown }
      }
      return { ...prev, [key]: !prev[key] }
    })
  }, [])

  // A bell when a great city begins its adhan, panned east/west of the selected place
  const chimedRef = useRef(new Set<string>())
  useEffect(() => {
    if (!soundOn || !chimesOn || !worldPulse) return
    const fresh = worldPulse.recent.find((c) => c.minutes < 0.75 && !chimedRef.current.has(`${c.place.id}:${c.period}`))
    if (!fresh) return
    chimedRef.current.add(`${fresh.place.id}:${fresh.period}`)
    if (chimedRef.current.size > 400) chimedRef.current.clear()
    const dLng = ((((fresh.place.lng - selected.lng + 180) % 360) + 360) % 360) - 180
    soundscape.adhanChime(fresh.period, Math.max(-1, Math.min(1, dLng / 90)), Math.min(1, Math.log10(fresh.pop / 4e5)))
  }, [chimesOn, selected.lng, soundOn, worldPulse])

  const switchDisplay = useCallback((next: DisplayMode) => {
    setDisplay(next)
    try {
      const url = new URL(window.location.href)
      if (next === 'masjid') url.searchParams.set('display', 'masjid')
      else url.searchParams.delete('display')
      window.history.replaceState(null, '', url)
    } catch {
      // Ignore history restrictions
    }
  }, [])

  // Keep contemplative soundscape harmony tuned to selected city's active period
  useEffect(() => {
    if (soundOn) {
      soundscape.setHarmony(activePeriod)
    }
  }, [activePeriod, soundOn])

  useEffect(() => {
    return () => soundscape.dispose()
  }, [])

  const choose = useCallback(
    (place: Place) => {
      autoPlaceRef.current = false
      setSelected(place)
      setFocusNonce((value) => value + 1)
      setLocateError(null)
      try {
        const url = new URL(window.location.href)
        if (!place.id.startsWith('pin-') && place.id !== 'here') {
          url.searchParams.set('city', place.id)
          url.searchParams.delete('lat')
          url.searchParams.delete('lng')
        } else {
          url.searchParams.delete('city')
          url.searchParams.set('lat', place.lat.toFixed(3))
          url.searchParams.set('lng', place.lng.toFixed(3))
        }
        window.history.replaceState(null, '', url)
      } catch {
        // Ignore history restrictions
      }
    },
    [],
  )

  function pick(lat: number, lng: number) {
    const city = nearestCity(lat, lng, 120) ?? (world ? nearestWorldCity(world, lat, lng, 90) : null)
    if (city) {
      choose(city)
      return
    }
    choose({
      id: `pin-${lat.toFixed(2)}-${lng.toFixed(2)}`,
      name: formatCoordinates(lat, lng),
      region: 'Selected on the globe',
      lat,
      lng,
      timeZone: null,
    })
  }

  function locate() {
    if (!navigator.geolocation) {
      setLocateError('This browser cannot share a location.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
        choose({
          id: 'here',
          name: 'Your Location',
          region: 'Detected on this device',
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          timeZone: zone || null,
        })
      },
      () => setLocateError('Location access declined. Pick a city or click anywhere on the globe.'),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    )
  }

  function toggleSave(id: string) {
    setSavedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function sharePlace() {
    const url = new URL(window.location.href)
    if (!selected.id.startsWith('pin-') && selected.id !== 'here') {
      url.searchParams.set('city', selected.id)
      url.searchParams.delete('lat')
      url.searchParams.delete('lng')
    } else {
      url.searchParams.delete('city')
      url.searchParams.set('lat', selected.lat.toFixed(3))
      url.searchParams.set('lng', selected.lng.toFixed(3))
    }
    void navigator.clipboard?.writeText(url.toString()).then(() => {
      setCopiedShare(true)
      window.setTimeout(() => setCopiedShare(false), 1800)
    })
  }

  // Time Machine actions
  const scrubFraction = useCallback(
    (fraction: number) => {
      const midnight = localMidnightMs(new Date(simMsRef.current), schedule.timeZone)
      const target = midnight + fraction * 86_400_000
      simMsRef.current = target
      setIsLive(false)
      if (warp > 1) setWarp(1)
      setNow(new Date(target))
    },
    [schedule.timeZone, warp],
  )

  const shiftDays = useCallback((days: number) => {
    const target = simMsRef.current + days * 86_400_000
    simMsRef.current = target
    setIsLive(false)
    setNow(new Date(target))
  }, [])

  const jumpDate = useCallback((isoDate: string) => {
    const [y, m, d] = isoDate.split('-').map(Number)
    if (!y || !m || !d) return
    const current = new Date(simMsRef.current)
    const nextDate = new Date(
      Date.UTC(
        y,
        m - 1,
        d,
        current.getUTCHours(),
        current.getUTCMinutes(),
        current.getUTCSeconds(),
      ),
    )
    simMsRef.current = nextDate.getTime()
    setIsLive(false)
    setNow(nextDate)
  }, [])

  const jumpPreset = useCallback((preset: 'marchEq' | 'juneSol' | 'septEq' | 'decSol') => {
    const current = new Date(simMsRef.current)
    const y = current.getUTCFullYear()
    const [month, day] =
      preset === 'marchEq'
        ? [2, 20]
        : preset === 'juneSol'
          ? [5, 21]
          : preset === 'septEq'
            ? [8, 22]
            : [11, 21]
    const nextDate = new Date(
      Date.UTC(y, month, day, current.getUTCHours(), current.getUTCMinutes(), current.getUTCSeconds()),
    )
    simMsRef.current = nextDate.getTime()
    setIsLive(false)
    setNow(nextDate)
  }, [])

  const handleSetWarp = useCallback((speed: WarpSpeed) => {
    if (speed !== 1) setIsLive(false)
    setWarp(speed)
  }, [])

  const returnLive = useCallback(() => {
    const real = Date.now()
    simMsRef.current = real
    setIsLive(true)
    setWarp(1)
    setNow(new Date(real))
  }, [])

  const toggleLayer = useCallback((key: keyof GlobeLayers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
  }, [])

  const toggleSound = useCallback(() => {
    const enabled = soundscape.toggle(activePeriod)
    setSoundOn(enabled)
  }, [activePeriod])

  const lockHighlight = useCallback((period: PeriodId) => {
    setLockedHighlight((prev) => (prev === period ? null : period))
  }, [])

  // Global Observatory Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return

      switch (event.key) {
        case ' ':
          event.preventDefault()
          setSpin((v) => !v)
          break
        case 'q':
        case 'Q':
          toggleLayer('qiblaArc')
          break
        case 'w':
        case 'W':
          toggleLayer('adhanWaves')
          break
        case 't':
        case 'T':
          setChronosOpen((v) => !v)
          break
        case 'l':
        case 'L':
          returnLive()
          break
        case 'm':
        case 'M':
          toggleSound()
          break
        case 'z':
        case 'Z':
          setZenMode((v) => !v)
          break
        case 'h':
        case 'H':
          toggleChrome('all')
          break
        case 'i':
        case 'I':
          toggleChrome('panel')
          break
        case 'b':
        case 'B':
          toggleChrome('dock')
          break
        case 'o':
        case 'O':
          setOrbitsOpen((v) => !v)
          break
        case 'd':
        case 'D':
          switchDisplay(display === 'masjid' ? 'explore' : 'masjid')
          break
        case '?':
          setShortcutsOpen((v) => !v)
          break
        case 'Escape':
          if (shortcutsOpen) setShortcutsOpen(false)
          else if (orbitsOpen) setOrbitsOpen(false)
          else if (zenMode) setZenMode(false)
          else if (lockedHighlight) setLockedHighlight(null)
          break
        default: {
          const num = Number(event.key)
          if (num >= 1 && num <= 6) {
            const p = PERIOD_IDS[num - 1]
            setLockedHighlight((prev) => (prev === p ? null : p))
          }
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [display, lockedHighlight, orbitsOpen, returnLive, shortcutsOpen, switchDisplay, toggleChrome, toggleLayer, toggleSound, zenMode])

  const effectiveHighlight = hoverHighlight ?? lockedHighlight

  const isMasjid = display === 'masjid'

  return (
    <div className={isMasjid ? 'app is-masjid' : 'app'}>
      <PrayerGlobe
        now={now}
        places={CITIES}
        selected={selected}
        savedIds={savedIds}
        markerPeriod={pulse.periodsByCity}
        highlight={isMasjid ? null : effectiveHighlight}
        selectedPeriod={schedule.current}
        spin={isMasjid ? true : spin}
        spinSpeed={isMasjid ? 0.03 : 0.065}
        compact={compact}
        zenMode={zenMode}
        surfaceMode={isMasjid ? 'earth' : surfaceMode}
        layers={
          isMasjid
            ? { ...layers, cities: false, graticule: false, qiblaArc: true, cityLights: true, ripples: true, sky: true }
            : layers
        }
        field={field}
        world={world}
        ripples={ripples}
        framing={
          isMasjid
            ? phone && portrait
              ? { x: 0, y: 0.95, zoom: 8.2 }
              : { x: compact ? 0 : -0.5, y: compact ? 0.45 : -0.02, zoom: compact ? 3.9 : 3.55 }
            : phone
              ? // Portrait phones: fit the globe's width, lifted between header and sheet
                { x: 0, y: portrait ? 0.34 : 0.05, zoom: portrait ? 8.4 : 4.2 }
              : !chrome.panel || zenMode
              ? { x: 0, y: compact ? 0.2 : 0.02, zoom: compact ? 3.65 : chrome.dock ? 4.1 : 3.85 }
              : undefined
        }
        flyTo={flyTo}
        bandOpacity={isMasjid ? [0.6, 0.6, 0.6, 0.6, 0.6, 0.6] : bandOpacity}
        flow={!isMasjid && flowOn ? flow : 0}
        landDots={landDots}
        focusNonce={focusNonce}
        zoomRef={zoomRef}
        onSelect={choose}
        onPick={pick}
      />
      <div className="vignette" />
      {isMasjid ? (
        <MasjidDisplay
          now={now}
          method={method}
          madhab={madhab}
          highLat={highLat}
          use12Hour={use12Hour}
          world={world}
          worldPulse={worldPulse}
          onPlace={choose}
          onFlyTo={(lat, lng, zoom) =>
            // The tour's distances are tuned for a landscape TV; portrait phones need ~2.3x to fit the globe
            setFlyTo({ lat, lng, zoom: zoom && phone && portrait ? zoom * 2.3 : zoom, nonce: Date.now() })
          }
          onMethod={setMethod}
          onMadhab={setMadhab}
          onToggle12Hour={() => setUse12Hour((v) => !v)}
          onExit={() => switchDisplay('explore')}
        />
      ) : (
        <Hud
          now={now}
          isLive={isLive}
          warp={warp}
          selected={selected}
          savedIds={savedIds}
          schedule={schedule}
          pulse={pulse}
          worldPulse={worldPulse}
          world={world}
          method={method}
          madhab={madhab}
          highLat={highLat}
          use12Hour={use12Hour}
          spin={spin}
          soundOn={soundOn}
          zenMode={zenMode}
          chronosOpen={chronosOpen}
          surfaceMode={surfaceMode}
          layers={layers}
          highlight={effectiveHighlight}
          lockedHighlight={lockedHighlight}
          locateError={locateError}
          copiedShare={copiedShare}
          shortcutsOpen={shortcutsOpen}
          onSelect={choose}
          onToggleSave={toggleSave}
          onShare={sharePlace}
          onMethod={setMethod}
          onMadhab={setMadhab}
          onHighLat={setHighLat}
          onToggle12Hour={() => setUse12Hour((v) => !v)}
          onHoverHighlight={setHoverHighlight}
          onLockHighlight={lockHighlight}
          onToggleSpin={() => setSpin((v) => !v)}
          onToggleSound={toggleSound}
          onToggleZen={() => setZenMode((v) => !v)}
          onToggleChronos={() => setChronosOpen((v) => !v)}
          onToggleShortcuts={() => setShortcutsOpen((v) => !v)}
          onSurfaceMode={setSurfaceMode}
          onToggleLayer={toggleLayer}
          onZoom={(direction) => zoomRef.current?.zoom(direction)}
          onFaceKaaba={() => zoomRef.current?.faceKaaba()}
          onResetTilt={() => zoomRef.current?.resetTilt()}
          onLocate={locate}
          onScrubFraction={scrubFraction}
          onShiftDays={shiftDays}
          onJumpDate={jumpDate}
          onJumpPreset={jumpPreset}
          onSetWarp={handleSetWarp}
          onReturnLive={returnLive}
          onOpenMasjid={() => switchDisplay('masjid')}
          reflectionsOn={reflectionsOn}
          onReflections={setReflectionsOn}
          onResetDefaults={resetDefaults}
          chrome={chrome}
          onToggleChrome={toggleChrome}
          orbitsOpen={orbitsOpen}
          onToggleOrbits={() => setOrbitsOpen((v) => !v)}
          bandOpacity={bandOpacity}
          onBandOpacity={(i, v) => setBandOpacity((prev) => prev.map((x, k) => (k === i ? v : x)))}
          flow={flow}
          onFlow={setFlow}
          flowOn={flowOn}
          onFlowOn={setFlowOn}
          chimesOn={chimesOn}
          onChimes={setChimesOn}
          landDots={landDots}
          onLandDots={(patch) => setLandDots((prev) => ({ ...prev, ...patch }))}
        />
      )}
    </div>
  )
}

function useMedia(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const onChange = () => setMatches(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [query])
  return matches
}
