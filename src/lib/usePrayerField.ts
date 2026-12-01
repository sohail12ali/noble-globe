import { useEffect, useState } from 'react'
import type { HighLatId, MadhabId, MethodId } from './prayer'
import { buildPrayerField, buildPrayerFieldSync, type PrayerBounds } from './prayerField'

const BUCKET_MS = 12 * 3600_000

/**
 * Prayer-boundary field shared by the globe shader, the 37k city lights and the world pulse.
 * Rebuilt only every 12 simulated hours (or when the rules change): within that window the
 * GPU/CPU just shift by elapsed minutes, which is exact.
 */
export function usePrayerField(now: Date, method: MethodId, madhab: MadhabId, highLat: HighLatId) {
  const anchorMs = Math.floor(now.getTime() / BUCKET_MS) * BUCKET_MS
  const [field, setField] = useState<PrayerBounds | null>(null)

  useEffect(() => {
    let cancelled = false
    const anchor = new Date(anchorMs)
    // Fast coarse field first, then a sharp one built in slices off the main thread's hot path
    setField(buildPrayerFieldSync(anchor, method, madhab, highLat, 180))
    void buildPrayerField(anchor, method, madhab, highLat, 720, () => cancelled).then((next) => {
      if (next && !cancelled) setField(next)
    })
    return () => {
      cancelled = true
    }
  }, [anchorMs, highLat, madhab, method])

  return field
}
