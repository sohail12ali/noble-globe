import {
  CalculationMethod,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
  Qibla,
  SunnahTimes,
} from 'adhan'
import type { Place } from './cities'
import { KAABA, estimatedTimeZone, haversineKm, solarAltitudeDeg } from './geo'
import { PERIOD_IDS, type PeriodId } from './periods'

export const METHOD_OPTIONS = [
  { id: 'MuslimWorldLeague', name: 'Muslim World League', detail: 'Fajr 18° · Isha 17°' },
  { id: 'UmmAlQura', name: 'Umm al-Qura (Makkah)', detail: 'Fajr 18.5° · Isha 90m' },
  { id: 'Egyptian', name: 'Egyptian General Authority', detail: 'Fajr 19.5° · Isha 17.5°' },
  { id: 'Karachi', name: 'Univ. of Islamic Sciences, Karachi', detail: 'Fajr 18° · Isha 18°' },
  { id: 'NorthAmerica', name: 'ISNA (North America)', detail: 'Fajr 15° · Isha 15°' },
  { id: 'MoonsightingCommittee', name: 'Moonsighting Committee', detail: 'Seasonal shafaq · 18°' },
  { id: 'Turkey', name: 'Diyanet (Türkiye)', detail: 'Fajr 18° · Isha 17°' },
  { id: 'Dubai', name: 'Dubai / UAE', detail: 'Fajr 18.2° · Isha 18.2°' },
  { id: 'Qatar', name: 'Qatar Calendar House', detail: 'Fajr 18° · Isha 90m' },
  { id: 'Kuwait', name: 'Kuwait', detail: 'Fajr 18° · Isha 17.5°' },
  { id: 'Singapore', name: 'MUIS (Singapore & SE Asia)', detail: 'Fajr 20° · Isha 18°' },
  { id: 'Tehran', name: 'Institute of Geophysics, Tehran', detail: 'Fajr 17.7° · Maghrib 4.5°' },
] as const

export type MethodId = (typeof METHOD_OPTIONS)[number]['id']
export type MadhabId = 'shafi' | 'hanafi'

export const HIGH_LAT_OPTIONS = [
  { id: 'recommended', name: 'Auto (Recommended)', detail: '7th of night above 48°N/S, else middle' },
  { id: 'middleofthenight', name: 'Middle of the Night', detail: 'Caps Fajr/Isha to half the night' },
  { id: 'seventhofthenight', name: 'Seventh of the Night', detail: 'Gentle high-latitude twilight bound' },
  { id: 'twilightangle', name: 'Angle-Based', detail: 'Proportional to Fajr/Isha depression angle' },
] as const

export type HighLatId = (typeof HIGH_LAT_OPTIONS)[number]['id']

export type SunnahWindows = {
  duhaStart: Date | null
  middleOfTheNight: Date | null
  lastThirdOfTheNight: Date | null
  inLastThird: boolean
}

export type PrayerSchedule = {
  current: PeriodId
  next: PeriodId
  currentAt: number
  nextAt: number
  /** Prayer and sunrise times for the place's local calendar day. */
  times: Record<PeriodId, Date | null>
  /** Sunnah intervals: Duha, Middle of the Night, Last Third (Tahajjud). */
  sunnah: SunnahWindows
  /** True when Fajr has not yet begun and the night prayer is still in. */
  beforeDawn: boolean
  qibla: number
  distanceToKaabaKm: number
  atKaaba: boolean
  solarAltitude: number
  dayLengthMinutes: number | null
  timeZone: string
  estimatedZone: boolean
}

export function timeZoneOf(place: Place) {
  if (place.timeZone) return { timeZone: place.timeZone, estimated: false }
  return { timeZone: estimatedTimeZone(place.lng), estimated: true }
}

export function getSchedule(
  place: Place,
  now: Date,
  method: MethodId,
  madhab: MadhabId,
  highLat: HighLatId = 'recommended',
): PrayerSchedule {
  const { timeZone, estimated } = timeZoneOf(place)
  const civil = civilDate(now, timeZone)
  const yesterday = addDays(civil, -1)
  const tomorrow = addDays(civil, 1)
  const coords = new Coordinates(place.lat, place.lng)
  const params = makeParams(method, madhab, highLat, coords)

  const todayTimes = new PrayerTimes(coords, civil, params)
  const yesterdayTimes = new PrayerTimes(coords, yesterday, params)
  const tomorrowTimes = new PrayerTimes(coords, tomorrow, params)

  const slots = [
    ...slotsOf(yesterdayTimes),
    ...slotsOf(todayTimes),
    ...slotsOf(tomorrowTimes),
  ].filter((slot) => Number.isFinite(slot.at))

  const nowMs = now.getTime()
  let current = slots[0]
  let next = slots[slots.length - 1]
  for (let i = 0; i < slots.length; i++) {
    if (slots[i].at <= nowMs) current = slots[i]
    else {
      next = slots[i]
      break
    }
  }

  const times = {} as Record<PeriodId, Date | null>
  for (const key of PERIOD_IDS) {
    const value = todayTimes[key]
    times[key] = value instanceof Date && Number.isFinite(value.getTime()) ? value : null
  }

  const fajrAt = times.fajr?.getTime()
  const beforeDawn = current?.id === 'isha' && fajrAt != null && nowMs < fajrAt

  const activeNightBase = beforeDawn ? yesterdayTimes : todayTimes
  let middleOfTheNight: Date | null = null
  let lastThirdOfTheNight: Date | null = null
  try {
    const sunnahTimes = new SunnahTimes(activeNightBase)
    if (Number.isFinite(sunnahTimes.middleOfTheNight.getTime())) {
      middleOfTheNight = sunnahTimes.middleOfTheNight
    }
    if (Number.isFinite(sunnahTimes.lastThirdOfTheNight.getTime())) {
      lastThirdOfTheNight = sunnahTimes.lastThirdOfTheNight
    }
  } catch {
    // High-latitude fallback
  }

  const sunriseMs = times.sunrise?.getTime() ?? null
  const maghribMs = times.maghrib?.getTime() ?? null
  const duhaStart = sunriseMs != null ? new Date(sunriseMs + 16 * 60_000) : null
  const dayLengthMinutes =
    sunriseMs != null && maghribMs != null && maghribMs > sunriseMs
      ? Math.round((maghribMs - sunriseMs) / 60_000)
      : null

  const nightEndMs = beforeDawn ? (fajrAt ?? nowMs) : (tomorrowTimes.fajr?.getTime() ?? nowMs)
  const inLastThird =
    lastThirdOfTheNight != null &&
    nowMs >= lastThirdOfTheNight.getTime() &&
    nowMs < nightEndMs

  const distanceToKaabaKm = haversineKm(place.lat, place.lng, KAABA.lat, KAABA.lng)

  return {
    current: current?.id ?? 'isha',
    next: next?.id ?? 'fajr',
    currentAt: current?.at ?? nowMs,
    nextAt: next?.at ?? nowMs,
    times,
    sunnah: {
      duhaStart,
      middleOfTheNight,
      lastThirdOfTheNight,
      inLastThird,
    },
    beforeDawn,
    qibla: Qibla(coords),
    distanceToKaabaKm,
    atKaaba: distanceToKaabaKm < 30,
    solarAltitude: solarAltitudeDeg(place.lat, place.lng, now),
    dayLengthMinutes,
    timeZone,
    estimatedZone: estimated,
  }
}

export function makeParams(
  method: MethodId,
  madhab: MadhabId,
  highLat: HighLatId = 'recommended',
  coords?: Coordinates,
) {
  const params = CalculationMethod[method]()
  params.madhab = madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi
  params.polarCircleResolution = PolarCircleResolution.AqrabYaum
  if (highLat === 'recommended') {
    if (coords && Math.abs(coords.latitude) > 45) {
      params.highLatitudeRule = HighLatitudeRule.recommended(coords)
    }
  } else if (highLat === 'middleofthenight') {
    params.highLatitudeRule = HighLatitudeRule.MiddleOfTheNight
  } else if (highLat === 'seventhofthenight') {
    params.highLatitudeRule = HighLatitudeRule.SeventhOfTheNight
  } else if (highLat === 'twilightangle') {
    params.highLatitudeRule = HighLatitudeRule.TwilightAngle
  }
  return params
}

export type ImminentAdhan = {
  place: Place
  period: PeriodId
  at: number
  msUntil: number
}

export type GlobalPulse = {
  counts: Record<PeriodId, number>
  imminent: ImminentAdhan[]
  periodsByCity: Record<string, PeriodId>
}

export function getGlobalPulse(
  places: Place[],
  now: Date,
  method: MethodId,
  madhab: MadhabId,
  highLat: HighLatId = 'recommended',
): GlobalPulse {
  const counts: Record<PeriodId, number> = {
    fajr: 0,
    sunrise: 0,
    dhuhr: 0,
    asr: 0,
    maghrib: 0,
    isha: 0,
  }
  const periodsByCity: Record<string, PeriodId> = {}
  const upcoming: ImminentAdhan[] = []
  const nowMs = now.getTime()

  for (const place of places) {
    const sched = getSchedule(place, now, method, madhab, highLat)
    counts[sched.current] += 1
    periodsByCity[place.id] = sched.current
    const msUntil = sched.nextAt - nowMs
    if (msUntil > 0 && msUntil <= 3 * 3600_000) {
      upcoming.push({
        place,
        period: sched.next,
        at: sched.nextAt,
        msUntil,
      })
    }
  }

  upcoming.sort((a, b) => a.msUntil - b.msUntil)
  return {
    counts,
    imminent: upcoming.slice(0, 5),
    periodsByCity,
  }
}

/**
 * Sample solar elevation across the selected place's 24-hour local calendar day.
 */
export function getLocalSolarCurve(place: Place, now: Date, samples = 72) {
  const { timeZone } = timeZoneOf(place)
  const startMs = localMidnightMs(now, timeZone)
  const points: { fraction: number; alt: number }[] = []
  for (let i = 0; i <= samples; i++) {
    const fraction = i / samples
    const sampleDate = new Date(startMs + fraction * 86_400_000)
    points.push({
      fraction,
      alt: solarAltitudeDeg(place.lat, place.lng, sampleDate),
    })
  }
  const currentFraction = Math.min(1, Math.max(0, (now.getTime() - startMs) / 86_400_000))
  return { points, startMs, currentFraction }
}

/** Convert an instant to the local day progress fraction (0..1) in `timeZone`. */
export function localDayFraction(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone)
  return (parts.hour * 3600 + parts.minute * 60 + parts.second) / 86_400
}

/** Epoch ms of 00:00:00 in the place's local civil day. */
export function localMidnightMs(now: Date, timeZone: string) {
  const parts = zonedParts(now, timeZone)
  const elapsedMs = (parts.hour * 3600 + parts.minute * 60 + parts.second) * 1000 + now.getMilliseconds()
  return now.getTime() - elapsedMs
}

function slotsOf(times: PrayerTimes) {
  return PERIOD_IDS.map((id) => ({
    id,
    at: readTime(times, id),
  }))
}

function readTime(times: PrayerTimes, id: PeriodId) {
  const value =
    id === 'fajr'
      ? times.fajr
      : id === 'sunrise'
        ? times.sunrise
        : id === 'dhuhr'
          ? times.dhuhr
          : id === 'asr'
            ? times.asr
            : id === 'maghrib'
              ? times.maghrib
              : times.isha
  return value instanceof Date ? value.getTime() : Number.NaN
}

function civilDate(now: Date, timeZone: string) {
  const parts = zonedParts(now, timeZone)
  return new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0, 0)
}

function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function zonedParts(date: Date, timeZone: string) {
  const bag: Record<string, string> = {}
  for (const part of new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date)) {
    if (part.type !== 'literal') bag[part.type] = part.value
  }
  let hour = Number(bag.hour)
  if (hour === 24) hour = 0
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour,
    minute: Number(bag.minute),
    second: Number(bag.second ?? 0),
  }
}

export function formatClock(date: Date, timeZone: string, use12Hour = false) {
  const parts = zonedParts(date, timeZone)
  const ss = String(parts.second).padStart(2, '0')
  const mm = String(parts.minute).padStart(2, '0')
  if (use12Hour) {
    const suffix = parts.hour >= 12 ? 'PM' : 'AM'
    const h12 = parts.hour % 12 || 12
    return `${h12}:${mm}:${ss} ${suffix}`
  }
  const hh = String(parts.hour).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

export function formatTime(date: Date | null, timeZone: string, use12Hour = false) {
  if (!date || !Number.isFinite(date.getTime())) return '—'
  const parts = zonedParts(date, timeZone)
  const mm = String(parts.minute).padStart(2, '0')
  if (use12Hour) {
    const suffix = parts.hour >= 12 ? 'pm' : 'am'
    const h12 = parts.hour % 12 || 12
    return `${h12}:${mm} ${suffix}`
  }
  return `${String(parts.hour).padStart(2, '0')}:${mm}`
}

export function formatDay(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatHijriDay(date: Date, timeZone: string) {
  for (const cal of ['en-u-ca-islamic-umalqura', 'en-u-ca-islamic-civil', 'en-u-ca-islamic']) {
    try {
      const formatted = new Intl.DateTimeFormat(cal, {
        timeZone,
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date)
      if (formatted && !formatted.includes('Invalid')) {
        return formatted.replace(/\s*AH$/i, '') + ' AH'
      }
    } catch {
      // Try next Islamic calendar variant
    }
  }
  return ''
}

export function formatZone(date: Date, timeZone: string) {
  const name = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'shortOffset',
    hour: '2-digit',
  })
    .formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value
  return (name ?? timeZone).replace('GMT', 'UTC')
}

export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`
}

export function formatShortCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`
}

export function compassPoint(bearing: number) {
  const names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  const index = Math.round((((bearing % 360) + 360) % 360) / 22.5) % 16
  return names[index]
}
