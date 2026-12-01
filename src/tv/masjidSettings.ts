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
}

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
  }
  // URL overrides make it easy to provision a TV: ?display=masjid&name=Al-Noor
  try {
    const params = new URLSearchParams(window.location.search)
    const name = params.get('name')
    if (name) merged.name = name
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
