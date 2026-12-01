import { useRef, type PointerEvent } from 'react'
import type { Place } from '../lib/cities'
import type { LunarInfo } from '../lib/geo'
import { PERIODS, PERIOD_LIST } from '../lib/periods'
import { getLocalSolarCurve, localDayFraction, type PrayerSchedule } from '../lib/prayer'

export function QiblaAstrolabe({
  bearing,
  atKaaba,
  accentColor,
}: {
  bearing: number
  atKaaba: boolean
  accentColor: string
}) {
  const normalized = ((bearing % 360) + 360) % 360
  const ticks = Array.from({ length: 24 }, (_, i) => i * 15)

  return (
    <svg className="astrolabe-svg" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <radialGradient id="astroBg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(215, 181, 109, 0.14)" />
          <stop offset="100%" stopColor="rgba(10, 12, 18, 0.65)" />
        </radialGradient>
      </defs>

      <circle cx="60" cy="60" r="54" fill="url(#astroBg)" stroke="rgba(244, 239, 230, 0.18)" strokeWidth="1" />
      <circle cx="60" cy="60" r="43" fill="none" stroke="rgba(215, 181, 109, 0.24)" strokeWidth="0.8" strokeDasharray="2 3" />
      <circle cx="60" cy="60" r="24" fill="none" stroke="rgba(244, 239, 230, 0.1)" strokeWidth="0.8" />

      {ticks.map((deg) => {
        const major = deg % 90 === 0
        const len = major ? 6 : deg % 45 === 0 ? 4.5 : 2.8
        return (
          <line
            key={deg}
            x1="60"
            y1={6}
            x2="60"
            y2={6 + len}
            stroke={major ? '#d7b56d' : 'rgba(244, 239, 230, 0.28)'}
            strokeWidth={major ? 1.3 : 0.8}
            transform={`rotate(${deg} 60 60)`}
          />
        )
      })}

      <text x="60" y="20" textAnchor="middle" className="astro-cardinal is-north">
        N
      </text>
      <text x="101" y="63.5" textAnchor="middle" className="astro-cardinal">
        E
      </text>
      <text x="60" y="106" textAnchor="middle" className="astro-cardinal">
        S
      </text>
      <text x="19" y="63.5" textAnchor="middle" className="astro-cardinal">
        W
      </text>

      {atKaaba ? (
        <g transform="translate(60 60)">
          <rect
            x="-9"
            y="-9"
            width="18"
            height="18"
            rx="2"
            fill="#15161c"
            stroke="#f5d487"
            strokeWidth="1.8"
            transform="rotate(45)"
          />
          <circle r="3.2" fill="#f5d487" />
        </g>
      ) : (
        <g transform={`rotate(${normalized} 60 60)`}>
          {/* Counter-tail */}
          <line x1="60" y1="60" x2="60" y2="82" stroke="rgba(244, 239, 230, 0.28)" strokeWidth="1.4" strokeLinecap="round" />
          {/* Golden Qibla Lance */}
          <line x1="60" y1="60" x2="60" y2="23" stroke={accentColor} strokeWidth="2" strokeLinecap="round" />
          <polygon points="60,13 55.2,25 60,22.2 64.8,25" fill="#f5d487" />
          {/* Kaaba diamond jewel near rim */}
          <rect
            x="57.2"
            y="10.2"
            width="5.6"
            height="5.6"
            fill="#f5d487"
            transform="rotate(45 60 13)"
            opacity="0.35"
          />
          <circle cx="60" cy="60" r="4" fill="#0c0d10" stroke="#f5d487" strokeWidth="1.6" />
        </g>
      )}
    </svg>
  )
}

export function SolarHorizonChart({
  place,
  now,
  schedule,
  onScrubFraction,
}: {
  place: Place
  now: Date
  schedule: PrayerSchedule
  onScrubFraction: (fraction: number) => void
}) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const dragging = useRef(false)

  const { points, currentFraction } = getLocalSolarCurve(place, now, 72)
  const width = 310
  const height = 108
  const padX = 8
  const padY = 12
  const innerW = width - padX * 2
  const innerH = height - padY * 2

  const xOf = (f: number) => padX + f * innerW
  const yOf = (alt: number) => {
    const clamped = Math.max(-90, Math.min(90, alt))
    return padY + ((90 - clamped) / 180) * innerH
  }

  const horizonY = yOf(0)
  const twilightY = yOf(-18)

  const pathD = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${xOf(pt.fraction).toFixed(1)},${yOf(pt.alt).toFixed(1)}`)
    .join(' ')

  const areaAboveD = `${pathD} L${xOf(1).toFixed(1)},${horizonY.toFixed(1)} L${xOf(0).toFixed(1)},${horizonY.toFixed(1)} Z`

  const sunX = xOf(currentFraction)
  const sunY = yOf(schedule.solarAltitude)

  const handlePointer = (event: PointerEvent<SVGSVGElement>) => {
    const node = svgRef.current
    if (!node) return
    const rect = node.getBoundingClientRect()
    const frac = Math.min(0.999, Math.max(0, (event.clientX - rect.left) / Math.max(1, rect.width)))
    onScrubFraction(frac)
  }

  return (
    <div className="solar-chart-wrap">
      <div className="solar-chart-head">
        <span>24h Solar Path</span>
        <span className="solar-alt-readout">
          Sun {schedule.solarAltitude >= 0 ? '+' : ''}
          {schedule.solarAltitude.toFixed(1)}°
          {schedule.dayLengthMinutes != null
            ? ` · Day ${Math.floor(schedule.dayLengthMinutes / 60)}h ${String(schedule.dayLengthMinutes % 60).padStart(2, '0')}m`
            : ''}
        </span>
      </div>

      <svg
        ref={svgRef}
        className="solar-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="slider"
        aria-label="Scrub solar elevation across the local day"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(currentFraction * 100)}
        onPointerDown={(e) => {
          dragging.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          handlePointer(e)
        }}
        onPointerMove={(e) => {
          if (dragging.current) handlePointer(e)
        }}
        onPointerUp={() => {
          dragging.current = false
        }}
        onPointerCancel={() => {
          dragging.current = false
        }}
      >
        <defs>
          <clipPath id="aboveHorizonClip">
            <rect x="0" y="0" width={width} height={horizonY} />
          </clipPath>
          <linearGradient id="dayFillGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffd27a" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#ee7c32" stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {/* Astronomical twilight band (-18° to 0°) */}
        <rect
          x={padX}
          y={horizonY}
          width={innerW}
          height={Math.max(0, twilightY - horizonY)}
          fill="rgba(195, 180, 255, 0.06)"
        />

        {/* -18° Twilight reference */}
        <line
          x1={padX}
          y1={twilightY}
          x2={width - padX}
          y2={twilightY}
          stroke="rgba(195, 180, 255, 0.16)"
          strokeWidth="0.8"
          strokeDasharray="2 3"
        />

        {/* 0° Geometric Horizon */}
        <line
          x1={padX}
          y1={horizonY}
          x2={width - padX}
          y2={horizonY}
          stroke="rgba(244, 239, 230, 0.28)"
          strokeWidth="1"
        />

        {/* Prayer markers along horizon */}
        {PERIOD_LIST.map((item) => {
          const t = schedule.times[item.id]
          if (!t) return null
          const f = localDayFraction(t, schedule.timeZone)
          const px = xOf(f)
          return (
            <g key={item.id}>
              <line
                x1={px}
                y1={padY}
                x2={px}
                y2={height - padY}
                stroke={item.color}
                strokeOpacity="0.32"
                strokeWidth="1"
              />
              <circle cx={px} cy={horizonY} r="2.3" fill={item.color} />
            </g>
          )
        })}

        {/* Sunlit area fill */}
        <path d={areaAboveD} fill="url(#dayFillGrad)" clipPath="url(#aboveHorizonClip)" />

        {/* Solar elevation curve */}
        <path
          d={pathD}
          fill="none"
          stroke={PERIODS[schedule.current].color}
          strokeWidth="1.75"
          strokeLinecap="round"
        />

        {/* Current time cursor & Sun orb */}
        <line
          x1={sunX}
          y1={padY - 2}
          x2={sunX}
          y2={height - padY + 2}
          stroke="rgba(245, 212, 135, 0.45)"
          strokeWidth="1"
        />
        <circle
          cx={sunX}
          cy={sunY}
          r="6.5"
          fill={schedule.solarAltitude >= -0.8 ? 'rgba(255, 210, 122, 0.28)' : 'rgba(130, 150, 255, 0.24)'}
        />
        <circle
          cx={sunX}
          cy={sunY}
          r="3.6"
          fill={schedule.solarAltitude >= -0.8 ? '#ffd27a' : '#c3b4ff'}
          stroke="#090b10"
          strokeWidth="1.1"
        />
      </svg>

      <div className="solar-chart-axis">
        <span>00:00</span>
        <span>06:00</span>
        <span>Noon</span>
        <span>18:00</span>
        <span>24:00</span>
      </div>
    </div>
  )
}

export function MoonDisc({ lunar }: { lunar: LunarInfo }) {
  const r = 16
  const cx = 20
  const cy = 20
  // Phase 0..1: compute terminator x-radius
  const p = lunar.phase
  const sweepOuter = p < 0.5 ? 1 : 0
  const k = Math.cos(2 * Math.PI * p)
  const rx = Math.abs(k) * r
  // Inner terminator sweep determines crescent vs gibbous
  const isGibbous = p > 0.25 && p < 0.75
  const sweepInner = p < 0.5 ? (isGibbous ? 1 : 0) : isGibbous ? 0 : 1

  const litPath =
    p < 0.015 || p > 0.985
      ? ''
      : Math.abs(p - 0.5) < 0.015
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`
        : `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweepOuter} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepInner} ${cx} ${cy - r} Z`

  return (
    <svg className="moon-svg" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx={cx} cy={cy} r={r} fill="rgba(244, 239, 230, 0.08)" stroke="rgba(244, 239, 230, 0.22)" strokeWidth="1" />
      {litPath ? <path d={litPath} fill="#f3e7c9" /> : null}
    </svg>
  )
}
