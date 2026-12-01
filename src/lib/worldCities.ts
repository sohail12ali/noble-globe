import { haversineKm } from './geo'
import type { Place } from './cities'

export type WorldCities = {
  count: number
  names: string[]
  country: Uint16Array
  zone: Int16Array
  lat: Float32Array
  lng: Float32Array
  pop: Float32Array
  countries: string[]
  zones: string[]
  /** Lowercased, accent-folded "name country" for search */
  haystack: string[]
}

type RawFile = {
  countries: string[]
  zones: string[]
  rows: [string, number, number, number, number, number][]
}

let pending: Promise<WorldCities> | null = null
let loaded: WorldCities | null = null

/** Lowercase and strip diacritics / transliteration marks so "sao paulo" finds "São Paulo". */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯʻʿʾ']/g, '')
    .toLowerCase()

/** Lazily fetch the 37k-city atlas generated from the Noble Salah dataset (sorted by population). */
export function loadWorldCities(): Promise<WorldCities> {
  if (loaded) return Promise.resolve(loaded)
  if (pending) return pending
  pending = fetch(`${import.meta.env.BASE_URL}data/world-cities.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`world-cities ${r.status}`)
      return r.json() as Promise<RawFile>
    })
    .then((raw) => {
      const n = raw.rows.length
      const w: WorldCities = {
        count: n,
        names: new Array(n),
        country: new Uint16Array(n),
        zone: new Int16Array(n),
        lat: new Float32Array(n),
        lng: new Float32Array(n),
        pop: new Float32Array(n),
        countries: raw.countries,
        zones: raw.zones,
        haystack: new Array(n),
      }
      raw.rows.forEach(([name, c, lat, lng, pop, z], i) => {
        w.names[i] = name
        w.country[i] = c
        w.zone[i] = z
        w.lat[i] = lat
        w.lng[i] = lng
        w.pop[i] = pop
        w.haystack[i] = fold(`${name} ${raw.countries[c]}`)
      })
      loaded = w
      return w
    })
    .catch((err) => {
      pending = null
      throw err
    })
  return pending
}

export function worldPlace(w: WorldCities, i: number): Place {
  return {
    id: `w-${i}`,
    name: w.names[i],
    region: w.countries[w.country[i]],
    lat: w.lat[i],
    lng: w.lng[i],
    timeZone: w.zone[i] >= 0 ? w.zones[w.zone[i]] : null,
  }
}

/** Population-ranked prefix-then-substring search. */
export function searchWorld(w: WorldCities, query: string, limit = 12): Place[] {
  const q = fold(query.trim())
  if (q.length < 2) return []
  const starts: number[] = []
  const contains: number[] = []
  for (let i = 0; i < w.count && starts.length < limit; i++) {
    const h = w.haystack[i]
    if (h.startsWith(q)) starts.push(i)
    else if (contains.length < limit && h.includes(q)) contains.push(i)
  }
  return [...starts, ...contains].slice(0, limit).map((i) => worldPlace(w, i))
}

export function nearestWorldCity(w: WorldCities, lat: number, lng: number, withinKm = 80): Place | null {
  let best = -1
  let bestScore = withinKm
  for (let i = 0; i < w.count; i++) {
    if (Math.abs(w.lat[i] - lat) > 2) continue
    const km = haversineKm(lat, lng, w.lat[i], w.lng[i])
    if (km > withinKm) continue
    // Prefer bigger cities when distances are similar
    const score = km - Math.log10(w.pop[i]) * 4
    if (score < bestScore) {
      best = i
      bestScore = score
    }
  }
  return best >= 0 ? worldPlace(w, best) : null
}

/** Best IANA zone for arbitrary coordinates: the nearest atlas city that has one. */
export function zoneNear(w: WorldCities, lat: number, lng: number, withinKm = 400): string | null {
  let bestKm = withinKm
  let zone: string | null = null
  for (let i = 0; i < w.count; i++) {
    if (w.zone[i] < 0 || Math.abs(w.lat[i] - lat) > 4) continue
    const km = haversineKm(lat, lng, w.lat[i], w.lng[i])
    if (km < bestKm) {
      bestKm = km
      zone = w.zones[w.zone[i]]
    }
  }
  return zone
}

/** Legacy / alternate IANA names browsers still report, mapped to the atlas names. */
const ZONE_ALIASES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
  'Asia/Istanbul': 'Europe/Istanbul',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Asia/Dacca': 'Asia/Dhaka',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Mountain': 'America/Denver',
  'US/Pacific': 'America/Los_Angeles',
}

export function deviceTimeZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return ZONE_ALIASES[zone] ?? zone
  } catch {
    return null
  }
}

/**
 * Privacy-safe "home city" guess: the most populous atlas city in the device's time zone.
 * Uses no network and no permission prompt.
 */
export function guessHomeCity(w: WorldCities): Place | null {
  const zone = deviceTimeZone()
  if (!zone) return null
  const zi = w.zones.indexOf(zone)
  if (zi < 0) return null
  for (let i = 0; i < w.count; i++) {
    if (w.zone[i] === zi) return worldPlace(w, i)
  }
  return null
}

/** Precise position only if the user already granted location to this site (never prompts). */
export async function grantedPosition(): Promise<{ lat: number; lng: number } | null> {
  try {
    const status = await navigator.permissions?.query({ name: 'geolocation' as PermissionName })
    if (status?.state !== 'granted') return null
    return await new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 600_000 },
      )
    })
  } catch {
    return null
  }
}
