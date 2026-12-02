/**
 * Geometry for the Noble Salah mark: a dotted globe whose dots fall into diagonal bands of
 * the five prayer colours (the bands the app draws across the real Earth), held in a thin
 * golden orbit with a crescent rising at the upper right. Shared by the favicon generator
 * (scripts/make-icon.mjs mirrors it) and the in-app <NobleMark>.
 */
export const MARK_BANDS = ['#4c6fff', '#c3b4ff', '#7ddec8', '#ee7c32', '#e5484d'] as const

export type MarkDot = { x: number; y: number; r: number; c: string; o: number }

export function markDots(cx = 32, cy = 33, R = 18.5): MarkDot[] {
  const dots: MarkDot[] = []
  const tilt = (-18 * Math.PI) / 180
  const spin = (28 * Math.PI) / 180
  const stepDeg = 15
  for (let lat = -75; lat <= 75; lat += stepDeg) {
    const cl = Math.cos((lat * Math.PI) / 180)
    const n = Math.max(1, Math.round((360 * cl) / stepDeg))
    for (let k = 0; k < n; k++) {
      const lng = (k / n) * Math.PI * 2 + (lat / stepDeg) * 0.21
      // point on the unit sphere, spun about Y then tilted about X
      let x = cl * Math.sin(lng + spin)
      let z = cl * Math.cos(lng + spin)
      let y = Math.sin((lat * Math.PI) / 180)
      const y2 = y * Math.cos(tilt) - z * Math.sin(tilt)
      const z2 = y * Math.sin(tilt) + z * Math.cos(tilt)
      y = y2
      z = z2
      if (z < 0.08) continue
      // diagonal sweep from night (lower left) to day (upper right)
      const u = (0.78 * x - 0.62 * y + 1) / 2
      const band = Math.min(MARK_BANDS.length - 1, Math.floor(u * MARK_BANDS.length))
      x = cx + x * R
      const py = cy - y * R
      dots.push({ x: +x.toFixed(2), y: +py.toFixed(2), r: +(0.55 + 1.05 * z).toFixed(2), c: MARK_BANDS[band], o: +(0.45 + 0.55 * z).toFixed(2) })
    }
  }
  return dots
}
