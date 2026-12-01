import { Coordinates, PrayerTimes } from 'adhan'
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
