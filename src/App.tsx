import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WarpSpeed } from './components/ChronosBar'
import { Hud } from './components/Hud'
import {
  PrayerGlobe,
  type GlobeHandle,
  type GlobeLayers,
  type GlobeSurfaceMode,
} from './globe/PrayerGlobe'
import { CITIES, nearestCity, type Place } from './lib/cities'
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

type StoredPrefs = {
  method?: MethodId
  madhab?: MadhabId
  highLat?: HighLatId
  use12Hour?: boolean
  surfaceMode?: GlobeSurfaceMode
  layers?: Partial<GlobeLayers>
  saved?: string[]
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
  return CITIES[0]
}

export default function App() {
  const [initialPrefs] = useState(loadPrefs)
  const compact = useMedia('(max-width: 960px)')
  const zoomRef = useRef<GlobeHandle | null>(null)

  const [method, setMethod] = useState<MethodId>(initialPrefs.method ?? 'MuslimWorldLeague')
  const [madhab, setMadhab] = useState<MadhabId>(initialPrefs.madhab ?? 'shafi')
  const [highLat, setHighLat] = useState<HighLatId>(initialPrefs.highLat ?? 'recommended')
  const [use12Hour, setUse12Hour] = useState<boolean>(initialPrefs.use12Hour ?? false)
  const [surfaceMode, setSurfaceMode] = useState<GlobeSurfaceMode>(initialPrefs.surfaceMode ?? 'sacred')
  const [layers, setLayers] = useState<GlobeLayers>(() => ({
    qiblaArc: initialPrefs.layers?.qiblaArc ?? true,
    adhanWaves: initialPrefs.layers?.adhanWaves ?? true,
    graticule: initialPrefs.layers?.graticule ?? true,
    cities: initialPrefs.layers?.cities ?? true,
    subsolar: initialPrefs.layers?.subsolar ?? false,
  }))
  const [savedIds, setSavedIds] = useState<Set<string>>(
    () => new Set(initialPrefs.saved ?? ['makkah', 'madinah', 'jerusalem', 'istanbul']),
  )

  const [selected, setSelected] = useState<Place>(resolveInitialPlace)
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
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignore storage quota errors
    }
  }, [highLat, layers, madhab, method, savedIds, surfaceMode, use12Hour])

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
    const city = nearestCity(lat, lng)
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
        case '?':
          setShortcutsOpen((v) => !v)
          break
        case 'Escape':
          if (shortcutsOpen) setShortcutsOpen(false)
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
  }, [lockedHighlight, returnLive, shortcutsOpen, toggleLayer, toggleSound, zenMode])

  const effectiveHighlight = hoverHighlight ?? lockedHighlight

  return (
    <div className="app">
      <PrayerGlobe
        now={now}
        places={CITIES}
        selected={selected}
        savedIds={savedIds}
        markerPeriod={pulse.periodsByCity}
        highlight={effectiveHighlight}
        selectedPeriod={schedule.current}
        spin={spin}
        compact={compact}
        zenMode={zenMode}
        surfaceMode={surfaceMode}
        layers={layers}
        method={method}
        madhab={madhab}
        highLat={highLat}
        focusNonce={focusNonce}
        zoomRef={zoomRef}
        onSelect={choose}
        onPick={pick}
      />
      <div className="vignette" />
      <Hud
        now={now}
        isLive={isLive}
        warp={warp}
        selected={selected}
        savedIds={savedIds}
        schedule={schedule}
        pulse={pulse}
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
      />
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
