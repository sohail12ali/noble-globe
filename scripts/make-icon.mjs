// Writes public/favicon.svg from the same geometry as src/lib/markGeometry.ts.
//   node scripts/make-icon.mjs
import fs from 'node:fs'
import path from 'node:path'

const BANDS = ['#4c6fff', '#c3b4ff', '#7ddec8', '#ee7c32', '#e5484d']

function markDots(cx = 32, cy = 33, R = 18.5) {
  const dots = []
  const tilt = (-18 * Math.PI) / 180
  const spin = (28 * Math.PI) / 180
  const stepDeg = 15
  for (let lat = -75; lat <= 75; lat += stepDeg) {
    const cl = Math.cos((lat * Math.PI) / 180)
    const n = Math.max(1, Math.round((360 * cl) / stepDeg))
    for (let k = 0; k < n; k++) {
      const lng = (k / n) * Math.PI * 2 + (lat / stepDeg) * 0.21
      let x = cl * Math.sin(lng + spin)
      let z = cl * Math.cos(lng + spin)
      let y = Math.sin((lat * Math.PI) / 180)
      const y2 = y * Math.cos(tilt) - z * Math.sin(tilt)
      const z2 = y * Math.sin(tilt) + z * Math.cos(tilt)
      y = y2
      z = z2
      if (z < 0.08) continue
      const u = (0.78 * x - 0.62 * y + 1) / 2
      const band = Math.min(BANDS.length - 1, Math.floor(u * BANDS.length))
      dots.push({ x: +(cx + x * R).toFixed(2), y: +(cy - y * R).toFixed(2), r: +(0.55 + 1.05 * z).toFixed(2), c: BANDS[band], o: +(0.45 + 0.55 * z).toFixed(2) })
    }
  }
  return dots
}

const dots = markDots()
  .map((d) => `<circle cx="${d.x}" cy="${d.y}" r="${d.r}" fill="${d.c}" fill-opacity="${d.o}"/>`)
  .join('')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="bg" cx="50%" cy="38%" r="78%"><stop offset="0" stop-color="#141c3c"/><stop offset="1" stop-color="#05060b"/></radialGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0.62" stop-color="#4c6fff" stop-opacity=".22"/><stop offset="1" stop-color="#4c6fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="au" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e6b0"/><stop offset="1" stop-color="#c99a45"/></linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#bg)"/>
  <circle cx="32" cy="33" r="24" fill="url(#glow)"/>
  <circle cx="32" cy="33" r="19.3" fill="#070a18"/>
  ${dots}
  <ellipse cx="32" cy="33" rx="27.5" ry="9.5" transform="rotate(-24 32 33)" fill="none" stroke="url(#au)" stroke-width="1.3" stroke-opacity=".9"/>
  <path d="M55.8 12.6a7 7 0 1 1-7.6-6.1 5.3 5.3 0 1 0 7.6 6.1z" fill="url(#au)"/>
</svg>
`
const out = path.resolve(import.meta.dirname, '..', 'public', 'favicon.svg')
fs.writeFileSync(out, svg)
console.log(`favicon: ${dots.length} bytes of dots, ${svg.length} bytes total`)
