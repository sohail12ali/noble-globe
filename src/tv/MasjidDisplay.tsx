import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { KAABA, getLunarInfo, horizonCoords, moonPosition, subsolarCoordinates } from '../lib/geo'
import { PERIODS, type PeriodId } from '../lib/periods'
import {
  compassPoint,
  formatCountdown,
  formatDay,
  formatHijriDay,
  formatTime,
  getSchedule,
  type HighLatId,
  type MadhabId,
  type MethodId,
} from '../lib/prayer'
import { grantedPosition, guessHomeCity, nearestWorldCity, type WorldCities } from '../lib/worldCities'
import { formatAgo, formatIn, formatPopulation, type WorldPulse } from '../lib/worldPulse'
import { PERIOD_LIST } from '../lib/periods'
import type { Place } from '../lib/cities'
import {
  burnInOffset,
  dayOfYear,
  isFriday,
  useDisplayContent,
  usePointerActive,
  useWakeLock,
} from './displayHooks'
import { IQAMAH_PRAYERS, iqamahAt, loadSettings, localTimeMs, saveSettings, type IqamahPrayer, type MasjidSettings } from './masjidSettings'
import { MasjidSettingsPanel } from './MasjidSettingsPanel'
import './masjid.css'
import { soundscape } from '../lib/soundscape'
import { ORBIT_SCENES, ORBIT_VERSES, OrbitScene } from '../components/Orbits'

type Props = {
  now: Date
  method: MethodId
  madhab: MadhabId
  highLat: HighLatId
  use12Hour: boolean
  world: WorldCities | null
  worldPulse: WorldPulse | null
  onPlace: (place: Place) => void
  onFlyTo: (lat: number, lng: number, zoom?: number) => void
  onMethod: (m: MethodId) => void
  onMadhab: (m: MadhabId) => void
  onToggle12Hour: () => void
  onExit: () => void
}

type Row = {
  id: PeriodId
  label: string
  arabic: string
  adhan: number | null
  iqamah: number | null
  isJumuah?: boolean
}

type Phase =
  | { kind: 'normal' }
  | { kind: 'adhan'; row: Row }
  | { kind: 'countdown'; row: Row }
  | { kind: 'prayer'; row: Row }

const ADHAN_SCREEN_MS = 3 * 60_000

export function MasjidDisplay({
  now,
  method,
  madhab,
  highLat,
  use12Hour,
  world,
  worldPulse,
  onPlace,
  onFlyTo,
  onMethod,
  onMadhab,
  onToggle12Hour,
  onExit,
}: Props) {
  const [settings, setSettings] = useState<MasjidSettings>(loadSettings)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const pointerActive = usePointerActive()
  const { ayat, names } = useDisplayContent()
  useWakeLock(true)

  useEffect(() => saveSettings(settings), [settings])

  // Until a location is set explicitly, follow the screen's own home city
  useEffect(() => {
    if (!world || settings.placeChosen) return
    let alive = true
    const home = guessHomeCity(world)
    if (home) setSettings((s) => (s.placeChosen ? s : { ...s, place: home }))
    void grantedPosition().then((pos) => {
      if (!alive || !pos) return
      const near = nearestWorldCity(world, pos.lat, pos.lng, 60)
      if (near) setSettings((s) => (s.placeChosen ? s : { ...s, place: near }))
    })
    return () => {
      alive = false
    }
  }, [settings.placeChosen, world])

  // Keep the shared globe selection on the masjid
  const place = settings.place
  useEffect(() => {
    onPlace(place)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.id, place.lat, place.lng])

  const schedule = useMemo(() => getSchedule(place, now, method, madhab, highLat), [highLat, madhab, method, now, place])
  const tz = schedule.timeZone
  const friday = isFriday(now, tz)

  const rows: Row[] = useMemo(() => {
    const list: Row[] = []
    for (const id of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as PeriodId[]) {
      const adhan = schedule.times[id]
      if (id === 'sunrise') {
        list.push({ id, label: 'Sunrise', arabic: PERIODS.sunrise.arabic, adhan: adhan?.getTime() ?? null, iqamah: null })
        continue
      }
      const prayer = id as IqamahPrayer
      if (id === 'dhuhr' && friday && settings.jumuah.length > 0) {
        const khutbah = localTimeMs(now, tz, settings.jumuah[0])
        list.push({
          id,
          label: "Jumu'ah",
          arabic: 'الجمعة',
          adhan: adhan?.getTime() ?? null,
          iqamah: khutbah,
          isJumuah: true,
        })
        continue
      }
      list.push({
        id,
        label: PERIODS[id].label,
        arabic: PERIODS[id].arabic,
        adhan: adhan?.getTime() ?? null,
        iqamah: iqamahAt(settings.iqamah[prayer], adhan, tz),
      })
    }
    return list
  }, [friday, now, schedule.times, settings.iqamah, settings.jumuah, tz])

  const nowMs = now.getTime()

  // Congregation state machine: adhan -> countdown to iqamah -> prayer in progress
  const phase: Phase = useMemo(() => {
    for (const row of rows) {
      if (row.id === 'sunrise' || row.adhan == null) continue
      const iq = row.iqamah ?? row.adhan
      if (nowMs >= row.adhan && nowMs < row.adhan + Math.min(ADHAN_SCREEN_MS, Math.max(60_000, iq - row.adhan)))
        return { kind: 'adhan', row }
      if (nowMs >= row.adhan && nowMs < iq) return { kind: 'countdown', row }
      if (nowMs >= iq && nowMs < iq + settings.prayerScreenMin * 60_000) return { kind: 'prayer', row }
    }
    return { kind: 'normal' }
  }, [nowMs, rows, settings.prayerScreenMin])

  // Next event for the hero card (adhan or iqamah, whichever comes first)
  const next = useMemo(() => {
    let best: { row: Row; at: number; what: 'Adhan' | 'Iqamah' | 'Khutbah' | 'Sunrise' } | null = null
    for (const row of rows) {
      const candidates: [number | null, 'Adhan' | 'Iqamah' | 'Khutbah' | 'Sunrise'][] =
        row.id === 'sunrise'
          ? [[row.adhan, 'Sunrise']]
          : [
              [row.adhan, 'Adhan'],
              [row.iqamah, row.isJumuah ? 'Khutbah' : 'Iqamah'],
            ]
      for (const [at, what] of candidates) {
        if (at != null && at > nowMs && (!best || at < best.at)) best = { row, at, what }
      }
    }
    if (!best) {
      // After Isha: tomorrow's Fajr from the schedule's rolling next boundary
      return {
        row: rows[0],
        at: schedule.nextAt,
        what: 'Adhan' as const,
        tomorrow: true,
      }
    }
    return { ...best, tomorrow: false }
  }, [nowMs, rows, schedule.nextAt])

  // Real athan at each adhan when enabled
  const lastAthanRef = useRef<string>('')
  useEffect(() => {
    if (phase.kind !== 'adhan' || !settings.athanAudio) return
    const key = `${phase.row.id}:${phase.row.adhan}`
    if (lastAthanRef.current === key) return
    lastAthanRef.current = key
    void soundscape.playAthan(phase.row.id === 'fajr')
  }, [phase, settings.athanAudio])

  const current = PERIODS[schedule.current]
  const accent = phase.kind === 'normal' ? current.color : PERIODS[phase.row.id].color

  // ---- Globe tour ----------------------------------------------------------------------------
  const [tourStep, setTourStep] = useState(0)
  const [caption, setCaption] = useState<{ title: string; sub: string; color: string } | null>(null)
  const worldRef = useRef(worldPulse)
  worldRef.current = worldPulse

  useEffect(() => {
    if (!settings.tour) return
    const id = window.setInterval(() => setTourStep((s) => s + 1), 22_000)
    return () => window.clearInterval(id)
  }, [settings.tour])

  useEffect(() => {
    if (!settings.tour || phase.kind !== 'normal') {
      onFlyTo(place.lat, place.lng, 3.55)
      setCaption(null)
      return
    }
    const pulse = worldRef.current
    const stop = tourStep % 4
    if (stop === 1 && pulse?.recent[0]) {
      const call = pulse.recent[0]
      onFlyTo(call.place.lat, call.place.lng, 3.1)
      setCaption({
        title: `${PERIODS[call.period].label} adhan · ${call.place.name}`,
        sub: `${call.place.region} · ${formatAgo(call.minutes)}`,
        color: PERIODS[call.period].color,
      })
    } else if (stop === 2) {
      onFlyTo(KAABA.lat, KAABA.lng, 3.25)
      setCaption({ title: 'Al-Masjid al-Haram · Makkah', sub: 'The Qibla of every prayer on Earth', color: '#f5d487' })
    } else if (stop === 3 && pulse?.upcoming[0]) {
      const call = pulse.upcoming[0]
      onFlyTo(call.place.lat, call.place.lng, 3.2)
      setCaption({
        title: `Next: ${PERIODS[call.period].label} · ${call.place.name}`,
        sub: `${call.place.region} · ${formatIn(call.minutes)}`,
        color: PERIODS[call.period].color,
      })
    } else {
      onFlyTo(place.lat, place.lng, 3.55)
      setCaption(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourStep, settings.tour, phase.kind, place.lat, place.lng])

  // ---- Ticker content --------------------------------------------------------------------------
  const doy = dayOfYear(now, tz)
  const ayah = ayat.length ? ayat[(doy - 1) % ayat.length] : null
  const slide = Math.floor(nowMs / 18_000)
  const nameOfAllah = names.length ? names[slide % names.length] : null
  const slideKinds = ['ayah', 'name', 'orbits', 'sky', ...(settings.announcement.trim() ? ['notice'] : [])] as const
  const tickerKind = slideKinds[Math.floor(nowMs / 18_000 / 1) % slideKinds.length]

  const sky = useMemo(() => {
    const sun = subsolarCoordinates(now)
    const moon = moonPosition(now)
    const sunH = horizonCoords(place.lat, place.lng, sun.lat, sun.lng)
    const moonH = horizonCoords(place.lat, place.lng, moon.lat, moon.lng)
    return { sunH, moonH, lunar: getLunarInfo(now) }
  }, [now, place.lat, place.lng])

  const hijri = formatHijriDay(now, tz)
  const drift = burnInOffset(nowMs)
  const clock = formatClockParts(now, tz, use12Hour)

  return (
    <div
      className={`masjid ${pointerActive ? 'show-controls' : 'hide-cursor'} phase-${phase.kind}`}
      style={
        {
          '--accent': accent,
          transform: `translate3d(${drift.x}px, ${drift.y}px, 0)`,
        } as CSSProperties
      }
    >
      <header className="m-top">
        <div className="m-brand">
          <MihrabMark />
          <div>
            <h1>{settings.name}</h1>
            <p className="m-sub">
              <span lang="ar">{settings.arabicName}</span>
              <span className="m-dot">·</span>
              {place.name}
              {place.region ? `, ${place.region}` : ''}
            </p>
          </div>
        </div>
        <div className="m-dates">
          <p>{formatDay(now, tz)}</p>
          <p className="m-hijri">{hijri}</p>
        </div>
        <div className="m-clock" aria-label="Current time">
          <span className="m-hm">{clock.hm}</span>
          <span className="m-sec">
            {clock.s}
            {clock.suffix ? <em>{clock.suffix}</em> : null}
          </span>
        </div>
      </header>

      <aside className="m-panel">
        <div className="m-next" style={{ '--c': PERIODS[next.row.id].color } as CSSProperties}>
          <p className="m-eyebrow">
            {next.what === 'Sunrise' ? 'Sunrise' : `Next ${next.what}`}
            {next.tomorrow ? ' · Tomorrow' : ''}
          </p>
          <div className="m-next-row">
            <div>
              <p className="m-next-name">{next.what === 'Sunrise' ? 'Shurūq' : next.row.label}</p>
              <p className="m-next-ar" lang="ar">
                {next.row.arabic}
              </p>
            </div>
            <div className="m-next-right">
              <p className="m-countdown">{formatCountdown(next.at - nowMs)}</p>
              <p className="m-next-at">at {formatTime(new Date(next.at), tz, use12Hour)}</p>
            </div>
          </div>
          <div className="m-progress">
            <span
              style={{
                width: `${Math.min(100, Math.max(0, ((nowMs - schedule.currentAt) / Math.max(1, schedule.nextAt - schedule.currentAt)) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="m-table" role="table" aria-label="Prayer timetable">
          <div className="m-thead" role="row">
            <span role="columnheader">Prayer</span>
            <span role="columnheader">Adhan</span>
            <span role="columnheader">{friday ? 'Iqamah / Khutbah' : 'Iqamah'}</span>
          </div>
          {rows.map((row) => {
            const isCurrent = schedule.current === row.id && !schedule.beforeDawn
            const isNext = next.row.id === row.id && !isCurrent
            const passed = row.adhan != null && nowMs > (row.iqamah ?? row.adhan) + 20 * 60_000 && !isCurrent
            return (
              <div
                key={row.id}
                role="row"
                className={`m-row ${row.id === 'sunrise' ? 'is-sunrise' : ''} ${isCurrent ? 'is-current' : ''} ${isNext ? 'is-next' : ''} ${passed ? 'is-passed' : ''}`}
                style={{ '--c': PERIODS[row.id].color } as CSSProperties}
              >
                <span className="m-name" role="cell">
                  <i aria-hidden="true" />
                  {row.label}
                  <small lang="ar">{row.arabic}</small>
                </span>
                <span className="m-time" role="cell">
                  {row.adhan ? formatTime(new Date(row.adhan), tz, use12Hour) : '—'}
                </span>
                <span className="m-time m-iq" role="cell">
                  {row.iqamah ? formatTime(new Date(row.iqamah), tz, use12Hour) : row.id === 'sunrise' ? '' : '—'}
                </span>
              </div>
            )
          })}
          {!friday && settings.jumuah.length ? (
            <div className="m-jumuah">
              <span>Jumu'ah</span>
              <strong>{settings.jumuah.map((t) => formatHHMM(t, use12Hour)).join(' · ')}</strong>
            </div>
          ) : null}
        </div>

        <div className="m-sky">
          <SkyChip
            label="Sun"
            value={`${sky.sunH.alt >= 0 ? '↑' : '↓'} ${Math.abs(sky.sunH.alt).toFixed(0)}° ${compassPoint(sky.sunH.az)}`}
            color="#ffcf6b"
          />
          <SkyChip
            label="Moon"
            value={`${sky.moonH.alt >= 0 ? '↑' : '↓'} ${Math.abs(sky.moonH.alt).toFixed(0)}° ${compassPoint(sky.moonH.az)} · ${Math.round(sky.lunar.illumination * 100)}%`}
            color="#cfd8ff"
          />
          <SkyChip label="Qibla" value={`${schedule.qibla.toFixed(1)}° ${compassPoint(schedule.qibla)}`} color="#f5d487" />
        </div>
      </aside>

      {caption ? (
        <div className="m-caption" key={caption.title} style={{ '--c': caption.color } as CSSProperties}>
          <span className="m-caption-dot" />
          <div>
            <p>{caption.title}</p>
            <small>{caption.sub}</small>
          </div>
        </div>
      ) : null}

      <section className="m-world" aria-label="Prayer around the world">
        <p className="m-eyebrow">Around the world now</p>
        {worldPulse ? (
          <>
            <div className="m-share">
              {PERIOD_LIST.map((p) => {
                const share = worldPulse.popCounts[p.id] / Math.max(1, worldPulse.totalPop)
                return share > 0 ? (
                  <span key={p.id} style={{ width: `${share * 100}%`, background: p.color }} />
                ) : null
              })}
            </div>
            <div className="m-share-legend">
              {PERIOD_LIST.filter((p) => p.id !== 'sunrise').map((p) => (
                <span key={p.id} style={{ '--c': p.color } as CSSProperties}>
                  <i />
                  {p.label} <b>{formatPopulation(worldPulse.popCounts[p.id])}</b>
                </span>
              ))}
            </div>
            <ul className="m-calls">
              {worldPulse.recent.slice(0, 4).map((call) => (
                <li key={call.place.id} style={{ '--c': PERIODS[call.period].color } as CSSProperties}>
                  <i className="m-live" />
                  <b>{PERIODS[call.period].label}</b>
                  <span>
                    {call.place.name}, {call.place.region}
                  </span>
                  <em>{formatAgo(call.minutes)}</em>
                </li>
              ))}
              {worldPulse.recent.length === 0
                ? worldPulse.upcoming.slice(0, 3).map((call) => (
                    <li key={call.place.id} className="is-upcoming" style={{ '--c': PERIODS[call.period].color } as CSSProperties}>
                      <i />
                      <b>{PERIODS[call.period].label}</b>
                      <span>
                        {call.place.name}, {call.place.region}
                      </span>
                      <em>{formatIn(call.minutes)}</em>
                    </li>
                  ))
                : null}
            </ul>
          </>
        ) : (
          <p className="m-loading">{world ? 'Listening for the adhan…' : 'Loading 37,000 cities…'}</p>
        )}
      </section>

      <footer className="m-ticker">
        <div className="m-ticker-slide" key={`${tickerKind}-${slide}`}>
          {tickerKind === 'ayah' && ayah ? (
            <>
              <p className="m-ayah-ar" lang="ar" dir="rtl">
                {ayah.ar}
              </p>
              <p className="m-ayah-en">
                “{ayah.en}” <cite>— {ayah.n} {ayah.s}:{ayah.a}</cite>
              </p>
            </>
          ) : tickerKind === 'name' && nameOfAllah ? (
            <div className="m-name-of-allah">
              <span className="m-num">{nameOfAllah.n}</span>
              <span className="m-asma" lang="ar">
                {nameOfAllah.ar}
              </span>
              <span className="m-asma-tr">{nameOfAllah.tr}</span>
              <span className="m-asma-en">{nameOfAllah.en}</span>
            </div>
          ) : tickerKind === 'orbits' ? (
            <div className="m-orbits">
              <div className="m-orbits-row" aria-hidden="true">
                {ORBIT_SCENES.map((scene) => (
                  <OrbitScene key={scene.id} id={scene.id} />
                ))}
              </div>
              <div>
                <p className="m-ayah-ar" lang="ar" dir="rtl">
                  {ORBIT_VERSES[0].ar}
                </p>
                <p className="m-ayah-en">
                  {ORBIT_VERSES[0].en} <cite>{ORBIT_VERSES[0].ref}</cite>
                </p>
              </div>
            </div>
          ) : tickerKind === 'notice' ? (
            <p className="m-notice">{settings.announcement}</p>
          ) : (
            <p className="m-skyline">
              <span>
                ☾ {sky.lunar.name} <small lang="ar">{sky.lunar.arabic}</small>
              </span>
              <span>Day length {schedule.dayLengthMinutes ? `${Math.floor(schedule.dayLengthMinutes / 60)}h ${schedule.dayLengthMinutes % 60}m` : '—'}</span>
              <span>Last third of the night {formatTime(schedule.sunnah.lastThirdOfTheNight, tz, use12Hour)}</span>
              <span>{Math.round(schedule.distanceToKaabaKm).toLocaleString()} km to the Kaaba</span>
            </p>
          )}
        </div>
      </footer>

      {phase.kind === 'adhan' ? (
        <div className="m-overlay m-overlay-adhan" style={{ '--c': PERIODS[phase.row.id].color } as CSSProperties}>
          <p className="m-ov-ar" lang="ar">
            حَيَّ عَلَى الصَّلَاةِ
          </p>
          <p className="m-ov-title">{phase.row.label} · Adhan</p>
          <p className="m-ov-sub">
            {phase.row.iqamah
              ? `${phase.row.isJumuah ? 'Khutbah' : 'Iqamah'} at ${formatTime(new Date(phase.row.iqamah), tz, use12Hour)}`
              : 'Come to prayer'}
          </p>
        </div>
      ) : null}

      {phase.kind === 'countdown' && phase.row.iqamah ? (
        <div className="m-overlay m-overlay-count" style={{ '--c': PERIODS[phase.row.id].color } as CSSProperties}>
          <p className="m-eyebrow">{phase.row.isJumuah ? 'Khutbah begins in' : `${phase.row.label} Iqamah in`}</p>
          <p className="m-ov-count">{formatMinSec(phase.row.iqamah - nowMs)}</p>
          <p className="m-ov-sub">Straighten the rows · Fill the gaps · Silence your phones</p>
        </div>
      ) : null}

      {phase.kind === 'prayer' ? (
        <div className="m-overlay m-overlay-prayer" style={{ '--c': PERIODS[phase.row.id].color } as CSSProperties}>
          <PhoneSilent />
          <p className="m-ov-title">{phase.row.label} prayer in congregation</p>
          <p className="m-ov-sub">Please keep your phone silent</p>
          <p className="m-ov-clock">{clock.hm}</p>
        </div>
      ) : null}

      <div className="m-controls">
        <button type="button" onClick={() => setSettingsOpen(true)}>
          Settings
        </button>
        <button
          type="button"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen()
            else void document.documentElement.requestFullscreen?.().catch(() => {})
          }}
        >
          Full screen
        </button>
        <button type="button" onClick={onExit}>
          Exit TV
        </button>
      </div>

      {settingsOpen ? (
        <MasjidSettingsPanel
          settings={settings}
          world={world}
          method={method}
          madhab={madhab}
          use12Hour={use12Hour}
          onChange={setSettings}
          onMethod={onMethod}
          onMadhab={onMadhab}
          onToggle12Hour={onToggle12Hour}
          onClose={() => setSettingsOpen(false)}
          iqamahPrayers={IQAMAH_PRAYERS}
        />
      ) : null}
    </div>
  )
}

function SkyChip({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="m-chip" style={{ '--c': color } as CSSProperties}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function formatClockParts(date: Date, timeZone: string, use12Hour: boolean) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: use12Hour ? 'h12' : 'h23',
  }).formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const hour = use12Hour ? String(Number(get('hour'))) : get('hour')
  return { hm: `${hour}:${get('minute')}`, s: get('second'), suffix: use12Hour ? get('dayPeriod') : '' }
}

function formatHHMM(hhmm: string, use12Hour: boolean) {
  const [h, m] = hhmm.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm
  if (!use12Hour) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`
}

function formatMinSec(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function MihrabMark() {
  return (
    <svg className="m-mark" viewBox="0 0 48 56" aria-hidden="true">
      <path
        d="M6 54V26C6 14 14 6 24 2c10 4 18 12 18 24v28"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path d="M13 54V29c0-7 4.5-12 11-15 6.5 3 11 8 11 15v25" fill="none" stroke="currentColor" strokeWidth="1.1" opacity="0.6" />
      <path d="M24 22l2 5.5 5.5.4-4.3 3.4 1.5 5.4L24 33.6l-4.7 3.1 1.5-5.4-4.3-3.4 5.5-.4z" fill="currentColor" />
    </svg>
  )
}

function PhoneSilent() {
  return (
    <svg className="m-phone" viewBox="0 0 64 64" aria-hidden="true">
      <rect x="20" y="6" width="24" height="44" rx="4" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <line x1="29" y1="44" x2="35" y2="44" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="10" y1="56" x2="54" y2="4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
