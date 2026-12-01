export const PERIOD_IDS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const

export type PeriodId = (typeof PERIOD_IDS)[number]

export type Period = {
  id: PeriodId
  label: string
  arabic: string
  detail: string
  rakah: string
  color: string
  /** Root frequency (Hz) for the optional ambient harmonic synthesizer */
  rootHz: number
}

export const PERIODS: Record<PeriodId, Period> = {
  fajr: {
    id: 'fajr',
    label: 'Fajr',
    arabic: 'الفجر',
    detail: 'True dawn breaks across the eastern horizon until sunrise',
    rakah: '2 Fard · 2 Sunnah',
    color: '#c3b4ff',
    rootHz: 174.61, // F3 — serene pre-dawn clarity
  },
  sunrise: {
    id: 'sunrise',
    label: 'Sunrise',
    arabic: 'الشروق',
    detail: 'Solar limb clears the horizon; Duha opens shortly after',
    rakah: 'Ishraq · Duha',
    color: '#ffb020',
    rootHz: 196.0, // G3 — warm morning ascent
  },
  dhuhr: {
    id: 'dhuhr',
    label: 'Dhuhr',
    arabic: 'الظهر',
    detail: 'After the sun crosses its zenith meridian until afternoon',
    rakah: '4 Fard · Sunnah',
    color: '#7ddec8',
    rootHz: 220.0, // A3 — clear midday equilibrium
  },
  asr: {
    id: 'asr',
    label: 'Asr',
    arabic: 'العصر',
    detail: 'Lengthening golden shadows through the late afternoon',
    rakah: '4 Fard',
    color: '#ee7c32',
    rootHz: 164.81, // E3 — amber afternoon warmth
  },
  maghrib: {
    id: 'maghrib',
    label: 'Maghrib',
    arabic: 'المغرب',
    detail: 'The sun dips below the western horizon into crimson dusk',
    rakah: '3 Fard · 2 Sunnah',
    color: '#e5484d',
    rootHz: 146.83, // D3 — contemplative twilight
  },
  isha: {
    id: 'isha',
    label: 'Isha',
    arabic: 'العشاء',
    detail: 'Twilight fades into deep night until the break of dawn',
    rakah: '4 Fard · Witr',
    color: '#4c6fff',
    rootHz: 130.81, // C3 — nocturnal stillness
  },
}

export const PERIOD_LIST = PERIOD_IDS.map((id) => PERIODS[id])

export function periodIndex(id: PeriodId) {
  return PERIOD_IDS.indexOf(id)
}
