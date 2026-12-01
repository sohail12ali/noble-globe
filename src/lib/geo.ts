import * as THREE from 'three'

const DEG = Math.PI / 180
const EARTH_RADIUS_KM = 6371

export const KAABA = {
  lat: 21.4225,
  lng: 39.8262,
} as const

export function latLngToVector(lat: number, lng: number, radius = 1) {
  const cosLat = Math.cos(lat * DEG)
  return new THREE.Vector3(
    -Math.cos(lng * DEG) * cosLat,
    Math.sin(lat * DEG),
    Math.sin(lng * DEG) * cosLat,
  ).multiplyScalar(radius)
}

export function vectorToLatLng(vector: THREE.Vector3) {
  const n = vector.clone().normalize()
  const lat = (Math.asin(THREE.MathUtils.clamp(n.y, -1, 1)) * 180) / Math.PI
  let lng = (Math.atan2(n.z, -n.x) * 180) / Math.PI
  if (lng > 180) lng -= 360
  if (lng < -180) lng += 360
  return { lat, lng }
}

/** Y rotation that brings this coordinate to the front of the globe (+Z). */
export function yawToFace(lat: number, lng: number) {
  const point = latLngToVector(lat, lng)
  return Math.atan2(-point.x, point.z)
}

export function formatCoordinates(lat: number, lng: number) {
  const ns = lat >= 0 ? 'N' : 'S'
  const ew = lng >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(2)}°${ns}  ${Math.abs(lng).toFixed(2)}°${ew}`
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const dLat = (lat2 - lat1) * DEG
  const dLng = (lng2 - lng1) * DEG
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

/**
 * Elevated 3D great-circle geodesic curve between two surface coordinates.
 * Rises gracefully proportional to angular separation so long Qibla paths clear the horizon.
 */
export function greatCircleArc(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  segments = 96,
  baseRadius = 1.006,
) {
  const start = latLngToVector(lat1, lng1, 1).normalize()
  const end = latLngToVector(lat2, lng2, 1).normalize()
  const dot = THREE.MathUtils.clamp(start.dot(end), -1, 1)
  const omega = Math.acos(dot)
  const points: THREE.Vector3[] = []

  if (omega < 0.002) return points

  const sinOmega = Math.sin(omega)
  const peakLift = Math.min(0.24, 0.025 + (omega / Math.PI) * 0.22)

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    let dir: THREE.Vector3
    if (sinOmega < 1e-4) {
      // Nearly antipodal: route over the north-biased great meridian
      const mid = start.clone().add(new THREE.Vector3(0, 0.5, 0)).cross(start).normalize()
      const halfAngle = t * Math.PI
      dir = start
        .clone()
        .multiplyScalar(Math.cos(halfAngle))
        .addScaledVector(mid, Math.sin(halfAngle))
        .normalize()
    } else {
      const a = Math.sin((1 - t) * omega) / sinOmega
      const b = Math.sin(t * omega) / sinOmega
      dir = new THREE.Vector3(
        start.x * a + end.x * b,
        start.y * a + end.y * b,
        start.z * a + end.z * b,
      ).normalize()
    }
    const arch = Math.sin(t * Math.PI)
    const radius = baseRadius + peakLift * Math.pow(arch, 0.88)
    points.push(dir.multiplyScalar(radius))
  }

  return points
}

/** Rough zone from longitude. Etc/GMT signs are inverted: Etc/GMT-5 is UTC+5. */
export function estimatedTimeZone(lng: number) {
  const offset = Math.max(-12, Math.min(14, Math.round(lng / 15)))
  if (offset === 0) return 'Etc/GMT'
  return offset > 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${Math.abs(offset)}`
}

export function subsolarCoordinates(date: Date) {
  const day = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86_400_000
  const gamma = ((2 * Math.PI) / 365.2422) * (day - 1)
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma)
  const eotMinutes =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma))
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600 +
    date.getUTCMilliseconds() / 3_600_000
  let subLng = -15 * (utcHours - 12 + eotMinutes / 60)
  subLng = ((((subLng + 180) % 360) + 360) % 360) - 180
  const declDeg = (decl * 180) / Math.PI
  return { lat: declDeg, lng: subLng }
}

/**
 * Earth-fixed direction of the sun, in the same space as latLngToVector.
 */
export function sunVector(date: Date, target = new THREE.Vector3()) {
  const { lat, lng } = subsolarCoordinates(date)
  return target.copy(latLngToVector(lat, lng))
}

const _tmpSite = new THREE.Vector3()
const _tmpSun = new THREE.Vector3()

/** True geometric solar altitude in degrees (-90° to +90°) at a place and instant. */
export function solarAltitudeDeg(lat: number, lng: number, date: Date) {
  _tmpSite.copy(latLngToVector(lat, lng, 1)).normalize()
  sunVector(date, _tmpSun).normalize()
  const sinAlt = THREE.MathUtils.clamp(_tmpSite.dot(_tmpSun), -1, 1)
  return (Math.asin(sinAlt) * 180) / Math.PI
}

export type LunarInfo = {
  /** Normalized phase 0..1 (0 = new, 0.5 = full) */
  phase: number
  /** Illuminated fraction 0..1 */
  illumination: number
  /** Lunar synodic age in days (0..29.53) */
  ageDays: number
  /** English + Arabic astronomical phase name */
  name: string
  arabic: string
  waxing: boolean
}

const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0)
const norm360 = (x: number) => ((x % 360) + 360) % 360

/** Greenwich mean sidereal time in degrees. */
export function gmstDeg(date: Date) {
  const d = (date.getTime() - J2000_MS) / 86_400_000
  return norm360(280.46061837 + 360.98564736629 * d)
}

/**
 * Low-precision geocentric lunar position (Meeus ch. 47, main terms; ~0.3° accuracy),
 * returned as the sublunar point on Earth plus ecliptic longitude for phase work.
 */
export function moonPosition(date: Date) {
  const d = (date.getTime() - J2000_MS) / 86_400_000
  const L = norm360(218.316 + 13.176396 * d)
  const M = norm360(134.963 + 13.064993 * d) * DEG
  const Ms = norm360(357.529 + 0.98560028 * d) * DEG
  const D = norm360(297.85 + 12.190749 * d) * DEG
  const F = norm360(93.272 + 13.22935 * d) * DEG

  const lon =
    L +
    6.289 * Math.sin(M) -
    1.274 * Math.sin(M - 2 * D) +
    0.658 * Math.sin(2 * D) -
    0.186 * Math.sin(Ms) -
    0.059 * Math.sin(2 * M - 2 * D) -
    0.057 * Math.sin(M - 2 * D + Ms) +
    0.053 * Math.sin(M + 2 * D) +
    0.046 * Math.sin(2 * D - Ms) +
    0.041 * Math.sin(M - Ms) -
    0.035 * Math.sin(D) -
    0.031 * Math.sin(M + Ms) -
    0.015 * Math.sin(2 * F - 2 * D) +
    0.011 * Math.sin(M - 4 * D)
  const lat =
    5.128 * Math.sin(F) +
    0.281 * Math.sin(M + F) -
    0.278 * Math.sin(F - M) -
    0.173 * Math.sin(F - 2 * D) -
    0.055 * Math.sin(F - M + 2 * D) -
    0.046 * Math.sin(F - M - 2 * D) +
    0.033 * Math.sin(F + 2 * D)
  const distanceKm = 385_001 - 20_905 * Math.cos(M) - 3_699 * Math.cos(2 * D - M) - 2_956 * Math.cos(2 * D)

  const eps = (23.439 - 0.0000004 * d) * DEG
  const lr = lon * DEG
  const br = lat * DEG
  const ra = Math.atan2(Math.sin(lr) * Math.cos(eps) - Math.tan(br) * Math.sin(eps), Math.cos(lr))
  const dec = Math.asin(Math.sin(br) * Math.cos(eps) + Math.cos(br) * Math.sin(eps) * Math.sin(lr))

  let subLng = norm360((ra * 180) / Math.PI - gmstDeg(date))
  if (subLng > 180) subLng -= 360
  // Sun ecliptic longitude for the elongation (phase)
  const sunL = norm360(280.46 + 0.9856474 * d)
  const sunLon = sunL + 1.915 * Math.sin(Ms) + 0.02 * Math.sin(2 * Ms)

  return {
    lat: (dec * 180) / Math.PI,
    lng: subLng,
    distanceKm,
    eclipticLon: norm360(lon),
    sunEclipticLon: norm360(sunLon),
  }
}

/** Earth-fixed direction of the moon, in the same space as latLngToVector. */
export function moonVector(date: Date, target = new THREE.Vector3()) {
  const { lat, lng } = moonPosition(date)
  return target.copy(latLngToVector(lat, lng))
}

/** Altitude / azimuth (degrees, azimuth clockwise from north) of a body with sub-point (bLat, bLng). */
export function horizonCoords(lat: number, lng: number, bLat: number, bLng: number) {
  const phi = lat * DEG
  const dec = bLat * DEG
  const H = (lng - bLng) * DEG
  const sinAlt = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)
  const alt = Math.asin(THREE.MathUtils.clamp(sinAlt, -1, 1))
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H))
  return { alt: alt / DEG, az: norm360(az / DEG) }
}

/**
 * Lunar phase from the true Sun–Moon elongation (not a mean synodic month),
 * so crescents line up with the 3D moon rendered in the sky.
 */
export function getLunarInfo(date: Date): LunarInfo {
  const SYNODIC_DAYS = 29.530588853
  const moon = moonPosition(date)
  const elong = norm360(moon.eclipticLon - moon.sunEclipticLon)
  const phase = elong / 360
  const ageDays = phase * SYNODIC_DAYS
  const illumination = 0.5 * (1 - Math.cos(elong * DEG))
  const waxing = phase < 0.5

  let name = 'New Moon'
  let arabic = 'المحاق'
  if (phase < 0.035 || phase > 0.965) {
    name = 'New Moon'
    arabic = 'المحاق'
  } else if (phase < 0.215) {
    name = 'Waxing Crescent · Hilal'
    arabic = 'الهلال المتزايد'
  } else if (phase < 0.285) {
    name = 'First Quarter'
    arabic = 'التربيع الأول'
  } else if (phase < 0.465) {
    name = 'Waxing Gibbous'
    arabic = 'الأحدب المتزايد'
  } else if (phase < 0.535) {
    name = 'Full Moon · Badr'
    arabic = 'البدر'
  } else if (phase < 0.715) {
    name = 'Waning Gibbous'
    arabic = 'الأحدب المتناقص'
  } else if (phase < 0.785) {
    name = 'Last Quarter'
    arabic = 'التربيع الأخير'
  } else {
    name = 'Waning Crescent'
    arabic = 'الهلال المتناقص'
  }

  return { phase, illumination, ageDays, name, arabic, waxing }
}
