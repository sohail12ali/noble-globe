import { CITIES, type Place } from '../lib/cities'
import { localMidnightMs } from '../lib/prayer'

export const IQAMAH_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const
export type IqamahPrayer = (typeof IQAMAH_PRAYERS)[number]

export type IqamahRule = {
  /** offset: minutes after adhan; fixed: a set congregation time ("HH:MM", masjid local) */
  mode: 'offset' | 'fixed'
  offset: number
  fixed: string
}

export type MasjidSettings = {
  name: string
  arabicName: string
  place: Place
  /** False until someone sets the location explicitly; until then the visitor's home city is used */
  placeChosen: boolean
  iqamah: Record<IqamahPrayer, IqamahRule>
  /** Jumu'ah khutbah times, "HH:MM" masjid local */
  jumuah: string[]
  /** Fly the globe between the masjid, Makkah and cities where the adhan is sounding */
  tour: boolean
  /** Free-text notice shown in the bottom ticker */
  announcement: string
  /** Minutes the "prayer in progress / silence phones" screen stays up after iqamah */
  prayerScreenMin: number
  /** Play the athan recording at each adhan (needs one tap on the TV to allow audio) */
  athanAudio: boolean
  /** Rotating verse cards over the globe */
  reflections: boolean
  /** Set once this screen has been set up (name, city); hides the first-run card */
  configured: boolean
}

/** Fields carried by a shareable setup link (everything that describes the masjid). */
const SHARED_KEYS = ['name', 'arabicName', 'place', 'iqamah', 'jumuah', 'tour', 'announcement', 'prayerScreenMin', 'reflections'] as const

const KEY = 'noble-globe:v3:masjid'

function defaultPlace(): Place {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const match = CITIES.find((c) => c.timeZone === (zone === 'Asia/Calcutta' ? 'Asia/Kolkata' : zone))
    if (match) return match
  } catch {
    // fall through
  }
  return CITIES[0]
}

export function defaultSettings(): MasjidSettings {
  return {
    name: 'Our Masjid',
    arabicName: 'بيت الله',
    place: defaultPlace(),
    placeChosen: false,
    iqamah: {
      fajr: { mode: 'offset', offset: 20, fixed: '06:00' },
      dhuhr: { mode: 'offset', offset: 15, fixed: '13:30' },
      asr: { mode: 'offset', offset: 15, fixed: '16:30' },
      maghrib: { mode: 'offset', offset: 5, fixed: '18:00' },
      isha: { mode: 'offset', offset: 15, fixed: '20:30' },
    },
    jumuah: ['13:15'],
    tour: true,
    announcement: '',
    prayerScreenMin: 12,
    athanAudio: false,
    reflections: true,
    configured: false,
  }
}

export function loadSettings(): MasjidSettings {
  const base = defaultSettings()
  let stored: Partial<MasjidSettings> = {}
  try {
    stored = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<MasjidSettings>
  } catch {
    stored = {}
  }
  const merged: MasjidSettings = {
    ...base,
    ...stored,
    iqamah: { ...base.iqamah, ...(stored.iqamah ?? {}) },
    // Screens set up before the first-run card existed count as configured if they were renamed
    configured: stored.configured ?? Boolean(stored.name && stored.name !== base.name),
  }
  // URL overrides make it easy to provision a TV: ?display=masjid&name=Al-Noor, or a full
  // setup link (?display=masjid&setup=...) copied from another screen's settings
  try {
    const params = new URLSearchParams(window.location.search)
    const name = params.get('name')
    if (name) {
      merged.name = name
      merged.configured = true
    }
    const shared = params.get('setup')
    if (shared) {
      const decoded = decodeSetup(shared)
      if (decoded) {
        Object.assign(merged, decoded, {
          iqamah: { ...base.iqamah, ...(decoded.iqamah ?? {}) },
          placeChosen: Boolean(decoded.place),
          configured: true,
        })
        saveSettings(merged)
        // Keep the address bar clean once the setup has been applied
        params.delete('setup')
        const url = new URL(window.location.href)
        url.search = params.toString()
        window.history.replaceState(null, '', url)
      }
    }
  } catch {
    // ignore
  }
  return merged
}

export function saveSettings(settings: MasjidSettings) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // Storage may be unavailable on locked-down signage browsers
  }
}

/** Epoch ms for "HH:MM" on the masjid's current local civil day. */
export function localTimeMs(now: Date, timeZone: string, hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return localMidnightMs(now, timeZone) + (h * 60 + m) * 60_000
}

export function iqamahAt(rule: IqamahRule, adhan: Date | null, timeZone: string): number | null {
  if (!adhan) return null
  if (rule.mode === 'fixed') {
    const t = localTimeMs(adhan, timeZone, rule.fixed)
    // A fixed time earlier than the adhan is a misconfiguration: never pray before the time enters
    if (t != null && t >= adhan.getTime()) return t
  }
  // Round up to the whole minute, as printed timetables do
  const raw = adhan.getTime() + Math.max(0, rule.offset) * 60_000
  return Math.ceil(raw / 60_000) * 60_000
}

/** A link that sets up another screen exactly like this one. */
export function buildSetupLink(settings: MasjidSettings) {
  const picked: Record<string, unknown> = {}
  for (const k of SHARED_KEYS) picked[k] = settings[k]
  const json = JSON.stringify(picked)
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  const url = new URL(window.location.href)
  url.search = ''
  url.searchParams.set('display', 'masjid')
  url.searchParams.set('setup', b64)
  return url.toString()
}

function decodeSetup(value: string): Partial<MasjidSettings> | null {
  try {
    const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const data = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const k of SHARED_KEYS) if (k in data) out[k] = data[k]
    return out as Partial<MasjidSettings>
  } catch {
    return null
  }
}
