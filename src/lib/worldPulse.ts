import type { Place } from './cities'
import { PERIOD_IDS, type PeriodId } from './periods'
import { lookupField, type FieldLookup, type PrayerBounds } from './prayerField'
import { worldPlace, type WorldCities } from './worldCities'

export type WorldCall = {
  place: Place
  period: PeriodId
  /** Minutes since (recent) or until (upcoming) the call */
  minutes: number
  pop: number
}

export type WorldPulse = {
  /** Cities per period across the whole atlas */
  cityCounts: Record<PeriodId, number>
  /** Population living inside each period right now */
  popCounts: Record<PeriodId, number>
  totalPop: number
  totalCities: number
  /** Large cities whose adhan began in the last few minutes, newest first */
  recent: WorldCall[]
  /** Large cities whose adhan comes next, soonest first */
  upcoming: WorldCall[]
}

const emptyCounts = (): Record<PeriodId, number> => ({ fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 })

/**
 * Sweep the full atlas against the prayer field. Large cities (>= minPop) feed the
 * "now calling" lists; every city feeds the counts. ~5 ms for 37k cities.
 */
export function computeWorldPulse(
  w: WorldCities,
  field: PrayerBounds,
  nowMs: number,
  { recentWindowMin = 12, upcomingWindowMin = 60, minPop = 400_000, limit = 10 } = {},
): WorldPulse {
  const cityCounts = emptyCounts()
  const popCounts = emptyCounts()
  let totalPop = 0
  const recent: { i: number; p: number; m: number }[] = []
  const upcoming: { i: number; p: number; m: number }[] = []
  const tmp: FieldLookup = { current: 0, sinceMin: 0, next: 0, untilMin: 0 }

  for (let i = 0; i < w.count; i++) {
    lookupField(field, w.lat[i], w.lng[i], nowMs, tmp)
    const id = PERIOD_IDS[tmp.current]
    cityCounts[id] += 1
    popCounts[id] += w.pop[i]
    totalPop += w.pop[i]
    if (w.pop[i] >= minPop) {
      // Sunrise is not a call to prayer, so it never enters the adhan feeds
      if (tmp.current !== 1 && tmp.sinceMin <= recentWindowMin) recent.push({ i, p: tmp.current, m: tmp.sinceMin })
      if (tmp.next !== 1 && tmp.untilMin <= upcomingWindowMin) upcoming.push({ i, p: tmp.next, m: tmp.untilMin })
    }
  }

  recent.sort((a, b) => a.m - b.m || w.pop[b.i] - w.pop[a.i])
  upcoming.sort((a, b) => a.m - b.m || w.pop[b.i] - w.pop[a.i])

  const toCall = (x: { i: number; p: number; m: number }): WorldCall => ({
    place: worldPlace(w, x.i),
    period: PERIOD_IDS[x.p],
    minutes: x.m,
    pop: w.pop[x.i],
  })

  return {
    cityCounts,
    popCounts,
    totalPop,
    totalCities: w.count,
    recent: dedupeByCountry(recent.map(toCall), limit),
    upcoming: dedupeByCountry(upcoming.map(toCall), limit),
  }
}

/** Keep the list varied: at most two cities per country. */
function dedupeByCountry(list: WorldCall[], limit: number) {
  const seen = new Map<string, number>()
  const out: WorldCall[] = []
  for (const call of list) {
    const n = seen.get(call.place.region) ?? 0
    if (n >= 2) continue
    seen.set(call.place.region, n + 1)
    out.push(call)
    if (out.length >= limit) break
  }
  return out
}

export function formatPopulation(n: number) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)}M`
  if (n >= 1e3) return `${Math.round(n / 1e3)}K`
  return String(Math.round(n))
}

export function formatAgo(minutes: number) {
  if (minutes < 1) return 'just now'
  return `${Math.round(minutes)} min ago`
}

export function formatIn(minutes: number) {
  if (minutes < 1) return 'any moment'
  if (minutes < 60) return `in ${Math.round(minutes)} min`
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return `in ${h}h ${String(m).padStart(2, '0')}m`
}
