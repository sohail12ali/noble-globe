import { Coordinates, PrayerTimes, Rounding } from 'adhan'
import { PERIOD_IDS, type PeriodId } from './periods'
import { makeParams, type HighLatId, type MadhabId, type MethodId } from './prayer'

/** Eighteen boundaries: yesterday, today, and tomorrow, each Fajr through Isha. */
export const BOUND_SLOTS = 18
const MISSING = 1_000_000

export type PrayerBounds = {
  data: Float32Array
  width: number
  height: number
  builtAt: number
}

/**
 * One row of prayer boundaries per latitude, at longitude 0.
 * The globe shader shifts them by four minutes per degree, which is exact
 * in the adhan model, so the color edges stay sharp at any zoom.
 * Row 0 is the south.
 */
export function buildPrayerFieldSync(
  now: Date,
  method: MethodId,
  madhab: MadhabId,
  highLat: HighLatId,
  height: number,
): PrayerBounds {
  return paint(computeRows(now, method, madhab, highLat, height), now)
}

export async function buildPrayerField(
  now: Date,
  method: MethodId,
  madhab: MadhabId,
  highLat: HighLatId,
  height: number,
  isCancelled: () => boolean,
): Promise<PrayerBounds | null> {
  const rows = await computeRowsAsync(now, method, madhab, highLat, height, isCancelled)
  if (!rows) return null
  return paint(rows, now)
}

function computeRows(now: Date, method: MethodId, madhab: MadhabId, highLat: HighLatId, height: number) {
  const rows: Float32Array[] = []
  for (let y = 0; y < height; y++) {
    const lat = latitudeForRow(y, height)
    rows.push(rowAt(now, method, madhab, highLat, lat, rows[rows.length - 1]))
  }
  return rows
}

async function computeRowsAsync(
  now: Date,
  method: MethodId,
  madhab: MadhabId,
  highLat: HighLatId,
  height: number,
  isCancelled: () => boolean,
) {
  const rows: Float32Array[] = []
  for (let y = 0; y < height; y++) {
    if (isCancelled()) return null
    const lat = latitudeForRow(y, height)
    rows.push(rowAt(now, method, madhab, highLat, lat, rows[rows.length - 1]))
    if (y % 24 === 23) await new Promise((resolve) => window.setTimeout(resolve, 0))
  }
  return rows
}

function latitudeForRow(y: number, height: number) {
  return Math.max(-89.3, Math.min(89.3, -90 + ((y + 0.5) / height) * 180))
}

function rowAt(
  now: Date,
  method: MethodId,
  madhab: MadhabId,
  highLat: HighLatId,
  lat: number,
  previous: Float32Array | undefined,
) {
  const row = new Float32Array(BOUND_SLOTS)
  row.fill(MISSING)
  try {
    const coords = new Coordinates(lat, 0)
    const params = makeParams(method, madhab, highLat, coords)
    // Unrounded times: minute-rounding makes each latitude row snap in 1-minute (0.25°)
    // steps, which draws the wavefronts and colour edges as visible staircases.
    params.rounding = Rounding.None
    const nowMs = now.getTime()
    let slot = 0
    for (const day of [-1, 0, 1]) {
      const times = new PrayerTimes(coords, addDays(now, day), params)
      for (const id of PERIOD_IDS) {
        const at = readTime(times, id)
        row[slot] = Number.isFinite(at) ? (at - nowMs) / 60_000 : MISSING
        slot += 1
      }
    }
    return row
  } catch {
    return previous ? new Float32Array(previous) : row
  }
}

function paint(rows: Float32Array[], now: Date): PrayerBounds {
  const height = rows.length
  const data = new Float32Array(BOUND_SLOTS * height)
  for (let y = 0; y < height; y++) {
    data.set(rows[y], y * BOUND_SLOTS)
  }
  return { data, width: BOUND_SLOTS, height, builtAt: now.getTime() }
}

function readTime(times: PrayerTimes, id: PeriodId) {
  switch (id) {
    case 'fajr':
      return times.fajr.getTime()
    case 'sunrise':
      return times.sunrise.getTime()
    case 'dhuhr':
      return times.dhuhr.getTime()
    case 'asr':
      return times.asr.getTime()
    case 'maghrib':
      return times.maghrib.getTime()
    case 'isha':
      return times.isha.getTime()
  }
}

function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export type FieldLookup = {
  /** Index 0..5 into PERIOD_IDS */
  current: number
  /** Minutes since the current period began */
  sinceMin: number
  next: number
  /** Minutes until the next period begins */
  untilMin: number
}

/**
 * CPU twin of the globe shader: reads the same latitude rows and shifts them four
 * minutes per degree of longitude. Costs ~36 reads, so it can sweep 37k cities per tick.
 */
export function lookupField(field: PrayerBounds, lat: number, lng: number, nowMs: number, out?: FieldLookup): FieldLookup {
  const res = out ?? { current: 5, sinceMin: 0, next: 0, untilMin: 0 }
  const h = field.height
  const row = ((lat + 90) / 180) * h - 0.5
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(row)))
  const y1 = Math.min(y0 + 1, h - 1)
  const t = Math.max(0, Math.min(1, row - y0))
  const minutesNow = (nowMs - field.builtAt) / 60_000
  const d = field.data
  let bestPast = Infinity
  let bestFuture = Infinity
  res.current = 5
  res.next = 0
  for (let i = 0; i < BOUND_SLOTS; i++) {
    const b0 = d[y0 * BOUND_SLOTS + i]
    const b1 = d[y1 * BOUND_SLOTS + i]
    if (b0 > 500_000 || b1 > 500_000) continue
    const at = b0 + (b1 - b0) * t - lng * 4
    const delta = minutesNow - at
    if (delta >= 0) {
      if (delta < bestPast) {
        bestPast = delta
        res.current = i % 6
      }
    } else if (-delta < bestFuture) {
      bestFuture = -delta
      res.next = i % 6
    }
  }
  res.sinceMin = Number.isFinite(bestPast) ? bestPast : 0
  res.untilMin = Number.isFinite(bestFuture) ? bestFuture : 0
  return res
}
