import { useMemo, type CSSProperties } from 'react'
import { PERIODS, PERIOD_IDS } from '../lib/periods'
import {
  formatClock,
  formatDay,
  localDayFraction,
  type PrayerSchedule,
} from '../lib/prayer'

export type WarpSpeed = 0 | 1 | 120 | 900 | 3600

type ChronosProps = {
  now: Date
  isLive: boolean
  warp: WarpSpeed
  schedule: PrayerSchedule
  use12Hour: boolean
  onScrubFraction: (fraction: number) => void
  onShiftDays: (days: number) => void
  onJumpDate: (isoDate: string) => void
  onJumpPreset: (preset: 'marchEq' | 'juneSol' | 'septEq' | 'decSol') => void
  onSetWarp: (speed: WarpSpeed) => void
  onReturnLive: () => void
}

const SPEEDS: { value: WarpSpeed; label: string; title: string }[] = [
  { value: 0, label: 'Hold', title: 'Freeze time at current instant' },
  { value: 1, label: '1×', title: 'Real-time clock speed' },
  { value: 120, label: '2m/s', title: '120× time-lapse (2 minutes per second)' },
  { value: 900, label: '15m/s', title: '900× time-lapse (15 minutes per second)' },
  { value: 3600, label: '1h/s', title: '3600× orbital sweep (24 hours in 24 seconds)' },
]

export function ChronosBar({
  now,
  isLive,
  warp,
  schedule,
  use12Hour,
  onScrubFraction,
  onShiftDays,
  onJumpDate,
  onJumpPreset,
  onSetWarp,
  onReturnLive,
}: ChronosProps) {
  const dayFraction = localDayFraction(now, schedule.timeZone)

  // Paint the 24-hour scrubber track with the exact prayer color bands of the selected place!
  const trackGradient = useMemo(() => {
    const stops: { pct: number; color: string }[] = [{ pct: 0, color: PERIODS.isha.color }]
    for (const id of PERIOD_IDS) {
      const dt = schedule.times[id]
      if (dt) {
        const pct = Math.min(100, Math.max(0, localDayFraction(dt, schedule.timeZone) * 100))
        stops.push({ pct, color: PERIODS[id].color })
      }
    }
    stops.sort((a, b) => a.pct - b.pct)
    const parts: string[] = []
    for (let i = 0; i < stops.length; i++) {
      const curr = stops[i]
      const next = stops[i + 1]
      parts.push(`${curr.color} ${curr.pct.toFixed(1)}%`)
      if (next && next.pct - curr.pct > 1.2) {
        parts.push(`${curr.color} ${(next.pct - 0.8).toFixed(1)}%`)
      }
    }
    parts.push(`${stops[stops.length - 1].color} 100%`)
    return `linear-gradient(90deg, ${parts.join(', ')})`
  }, [schedule.timeZone, schedule.times])

  const dateValue = useMemo(() => {
    const y = now.getUTCFullYear()
    const m = String(now.getUTCMonth() + 1).padStart(2, '0')
    const d = String(now.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }, [now])

  return (
    <section className="chronos" aria-label="Time and season observatory controls">
      <div className="chronos-top">
        <div className="chronos-status">
          <span className={`live-pill ${isLive ? 'is-live' : 'is-sim'}`}>
            <span className="live-dot" aria-hidden="true" />
            {isLive ? 'Live Earth' : 'Simulated Time'}
          </span>
          <span className="chronos-readout">
            {formatDay(now, schedule.timeZone)} · {formatClock(now, schedule.timeZone, use12Hour)}
          </span>
          {!isLive ? (
            <button type="button" className="chronos-reset" onClick={onReturnLive}>
              Return to Live
            </button>
          ) : null}
        </div>

        <div className="chronos-speeds" role="group" aria-label="Time-lapse speed">
          {SPEEDS.map((item) => (
            <button
              key={item.value}
              type="button"
              title={item.title}
              aria-pressed={warp === item.value}
              onClick={() => onSetWarp(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="chronos-scrubber-row">
        <label className="scrubber-wrap">
          <span className="sr">Scrub local 24-hour prayer timeline</span>
          <input
            type="range"
            min={0}
            max={1440}
            step={1}
            value={Math.round(dayFraction * 1440)}
            style={{ '--prayer-track': trackGradient } as CSSProperties}
            onChange={(event) => onScrubFraction(Number(event.target.value) / 1440)}
          />
        </label>

        <div className="chronos-seasons">
          <button type="button" onClick={() => onShiftDays(-1)} title="Previous day">
            −1d
          </button>
          <button type="button" onClick={() => onShiftDays(1)} title="Next day">
            +1d
          </button>
          <button type="button" onClick={() => onJumpPreset('marchEq')} title="March Equinox">
            Equinox
          </button>
          <button type="button" onClick={() => onJumpPreset('juneSol')} title="June Solstice (Northern Summer)">
            Jun Sol
          </button>
          <button type="button" onClick={() => onJumpPreset('decSol')} title="December Solstice (Northern Winter)">
            Dec Sol
          </button>
          <label className="date-Jump" title="Jump to any calendar date">
            <span className="sr">Choose date</span>
            <input
              type="date"
              value={dateValue}
              onChange={(event) => {
                if (event.target.value) onJumpDate(event.target.value)
              }}
            />
          </label>
        </div>
      </div>
    </section>
  )
}
