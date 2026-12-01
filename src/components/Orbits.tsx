import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * "Kullun fī falak": from the atom to the galaxy to the ṭawāf, everything turns around
 * the centre assigned to it. Five animated SVG scenes share one 200x200 canvas.
 * Every orbit turns counter-clockwise as seen from above, as the Moon, the planets and
 * the pilgrims in ṭawāf do.
 */

export const ORBIT_VERSES = [
  {
    ref: 'Yā-Sīn 36:40',
    ar: 'لَا ٱلشَّمْسُ يَنۢبَغِى لَهَآ أَن تُدْرِكَ ٱلْقَمَرَ وَلَا ٱلَّيْلُ سَابِقُ ٱلنَّهَارِ وَكُلٌّ فِى فَلَكٍ يَسْبَحُونَ',
    en: 'It is not allowable for the sun to reach the moon, nor does the night overtake the day, but each, in an orbit, is swimming.',
  },
  {
    ref: 'Al-Anbiyāʾ 21:33',
    ar: 'وَهُوَ ٱلَّذِى خَلَقَ ٱلَّيْلَ وَٱلنَّهَارَ وَٱلشَّمْسَ وَٱلْقَمَرَ كُلٌّ فِى فَلَكٍ يَسْبَحُونَ',
    en: 'And it is He who created the night and the day and the sun and the moon; all [heavenly bodies] in an orbit are swimming.',
  },
  {
    ref: 'Yā-Sīn 36:38',
    ar: 'وَٱلشَّمْسُ تَجْرِى لِمُسْتَقَرٍّ لَّهَا ذَٰلِكَ تَقْدِيرُ ٱلْعَزِيزِ ٱلْعَلِيمِ',
    en: 'And the sun runs [on course] toward its stopping point. That is the determination of the Exalted in Might, the Knowing.',
  },
] as const

export type OrbitSceneId = 'atom' | 'moon' | 'sun' | 'galaxy' | 'tawaf'

export type OrbitSceneInfo = {
  id: OrbitSceneId
  title: string
  arabic: string
  caption: string
  centre: string
  scale: string
  period: string
}

export const ORBIT_SCENES: OrbitSceneInfo[] = [
  {
    id: 'atom',
    title: 'The Atom',
    arabic: 'الذرّة',
    caption: 'Electrons held around their nucleus',
    centre: 'Nucleus',
    scale: '~10⁻¹⁰ m',
    period: '~10⁻¹⁶ s',
  },
  {
    id: 'moon',
    title: 'Earth & Moon',
    arabic: 'الأرض والقمر',
    caption: 'The Moon around the Earth, counting our months',
    centre: 'Earth',
    scale: '384,400 km',
    period: '27.3 days',
  },
  {
    id: 'sun',
    title: 'The Sun',
    arabic: 'الشمس',
    caption: 'Earth and the planets around the Sun, counting our years',
    centre: 'Sun',
    scale: '150 million km',
    period: '365.25 days',
  },
  {
    id: 'galaxy',
    title: 'The Galaxy',
    arabic: 'المجرّة',
    caption: 'The Sun and its family around the galactic centre',
    centre: 'Galactic core',
    scale: '26,000 light-years',
    period: '~230 million years',
  },
  {
    id: 'tawaf',
    title: 'The Ṭawāf',
    arabic: 'الطواف',
    caption: 'Hearts and feet around the Kaaba, beginning at the Black Stone',
    centre: 'The Kaaba',
    scale: 'Al-Masjid al-Ḥarām',
    period: '7 circuits',
  },
]

const SCENE_MS = 9000

const spin = (dur: number) => (
  <animateTransform attributeName="transform" type="rotate" from="0 100 100" to="-360 100 100" dur={`${dur}s`} repeatCount="indefinite" />
)

/** A fading comet tail behind a body orbiting counter-clockwise at radius r (body sits at angle 0). */
function Trail({ r, color, span = 50, width = 2 }: { r: number; color: string; span?: number; width?: number }) {
  const segments = 6
  return (
    <g>
      {Array.from({ length: segments }, (_, i) => {
        const a0 = ((i * span) / segments) * (Math.PI / 180)
        const a1 = (((i + 1) * span) / segments) * (Math.PI / 180)
        const x0 = 100 + Math.cos(a0) * r
        const y0 = 100 + Math.sin(a0) * r
        const x1 = 100 + Math.cos(a1) * r
        const y1 = 100 + Math.sin(a1) * r
        return (
          <path
            key={i}
            d={`M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`}
            fill="none"
            stroke={color}
            strokeWidth={width * (1 - i / segments)}
            strokeLinecap="round"
            opacity={0.55 * (1 - i / segments)}
          />
        )
      })}
    </g>
  )
}

function Defs() {
  return (
    <defs>
      <filter id="orb-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.4" result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <radialGradient id="orb-sun">
        <stop offset="0" stopColor="#fff6d8" />
        <stop offset="0.45" stopColor="#ffc54d" />
        <stop offset="1" stopColor="#ff8a1f" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="orb-earth" cx="38%" cy="35%">
        <stop offset="0" stopColor="#8fd3ff" />
        <stop offset="0.6" stopColor="#2c6fd6" />
        <stop offset="1" stopColor="#0a1e48" />
      </radialGradient>
      <radialGradient id="orb-core">
        <stop offset="0" stopColor="#fff3d6" />
        <stop offset="0.35" stopColor="#f1c98a" stopOpacity="0.85" />
        <stop offset="1" stopColor="#6a5bd1" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="orb-nucleus">
        <stop offset="0" stopColor="#fff1c9" />
        <stop offset="0.5" stopColor="#f5d487" />
        <stop offset="1" stopColor="#f5d487" stopOpacity="0" />
      </radialGradient>
    </defs>
  )
}

function Atom() {
  const orbit = 'M 30,100 a 70,24 0 1,0 140,0 a 70,24 0 1,0 -140,0'
  return (
    <g>
      {[0, 60, 120].map((angle, i) => (
        <g key={angle} transform={`rotate(${angle} 100 100)`}>
          <path d={orbit} fill="none" stroke="var(--orb-line)" strokeWidth="0.8" />
          <circle r="3.6" fill="var(--orb-a)" filter="url(#orb-glow)">
            <animateMotion path={orbit} dur={`${2.4 + i * 0.7}s`} repeatCount="indefinite" begin={`${-i * 0.6}s`} />
          </circle>
        </g>
      ))}
      <circle cx="100" cy="100" r="18" fill="url(#orb-nucleus)" opacity="0.6" />
      {[
        [96, 97, 'var(--orb-b)'],
        [104, 97, 'var(--orb-a)'],
        [100, 104, 'var(--orb-b)'],
        [95, 104, 'var(--orb-a)'],
        [105, 104, 'var(--orb-b)'],
      ].map(([x, y, c], i) => (
        <circle key={i} cx={x} cy={y} r="3.6" fill={c as string} />
      ))}
    </g>
  )
}

function EarthMoon() {
  return (
    <g>
      <circle cx="100" cy="100" r="70" fill="none" stroke="var(--orb-line)" strokeDasharray="2 4" />
      <circle cx="100" cy="100" r="30" fill="#5aa2ff" opacity="0.12" />
      <circle cx="100" cy="100" r="26" fill="url(#orb-earth)" />
      <path d="M86 88c6-4 13-2 15 3s8 4 9 9-6 9-11 7-10 1-13-4 0-11 0-15z" fill="#4f9a5d" opacity="0.75" />
      <path d="M108 112c4-1 8 1 9 4s-3 5-6 4-5-6-3-8z" fill="#4f9a5d" opacity="0.6" />
      <g>
        {spin(9)}
        <Trail r={70} color="#d9d6cf" span={60} width={2.4} />
        <circle cx="170" cy="100" r="7" fill="#d9d6cf" filter="url(#orb-glow)" />
        {/* the lit side always faces the sun (off to the left) */}
        <path d="M170 93a7 7 0 0 1 0 14a4 7 0 0 0 0-14z" fill="#1a1c26" opacity="0.7" />
      </g>
    </g>
  )
}

function SolarSystem() {
  const planets = [
    { r: 26, size: 2.4, color: '#c9b9a6', dur: 3 },
    { r: 39, size: 3.4, color: '#f0c27b', dur: 5 },
    { r: 54, size: 3.8, color: '#5aa2ff', dur: 8, moon: true },
    { r: 68, size: 3, color: '#e0714b', dur: 12 },
    { r: 88, size: 7, color: '#e6c79a', dur: 24 },
  ]
  return (
    <g>
      {planets.map((p) => (
        <circle key={p.r} cx="100" cy="100" r={p.r} fill="none" stroke="var(--orb-line)" strokeWidth="0.7" />
      ))}
      <circle cx="100" cy="100" r="24" fill="url(#orb-sun)">
        <animate attributeName="r" values="22;25;22" dur="4s" repeatCount="indefinite" />
      </circle>
      <circle cx="100" cy="100" r="10" fill="#ffe7a3" filter="url(#orb-glow)" />
      {planets.map((p) => (
        <g key={`p${p.r}`}>
          {spin(p.dur)}
          <Trail r={p.r} color={p.color} span={p.moon ? 70 : 45} width={p.size * 0.8} />
          <circle cx={100 + p.r} cy="100" r={p.size} fill={p.color} />
          {p.moon ? (
            <g transform={`translate(${100 + p.r} 100)`}>
              <g>
                <animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="1.4s" repeatCount="indefinite" />
                <circle cx="8" cy="0" r="1.3" fill="#ddd" />
              </g>
            </g>
          ) : null}
        </g>
      ))}
    </g>
  )
}

const GALAXY_STARS = (() => {
  const stars: { x: number; y: number; r: number; o: number; warm: boolean }[] = []
  let seed = 7
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let arm = 0; arm < 4; arm++) {
    for (let i = 0; i < 80; i++) {
      const t = i / 80
      const theta = arm * (Math.PI / 2) - t * 4.2
      const rad = 8 + t * 86
      const jitter = (rand() - 0.5) * (6 + t * 14)
      stars.push({
        x: 100 + Math.cos(theta) * rad + jitter,
        y: 100 + Math.sin(theta) * rad * 0.92 + (rand() - 0.5) * 6,
        r: 0.5 + rand() * 1.3,
        o: 0.35 + rand() * 0.65,
        warm: rand() < 0.18,
      })
    }
  }
  return stars
})()

function Galaxy() {
  return (
    <g>
      <g>
        {spin(70)}
        {GALAXY_STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.warm ? '#ffd7a0' : '#cfd8ff'} opacity={s.o} />
        ))}
        {/* our Sun, two-thirds of the way out */}
        <g>
          <circle cx="158" cy="122" r="6" fill="none" stroke="#ffd36b" strokeWidth="0.6" opacity="0.8">
            <animate attributeName="r" values="4;9;4" dur="2.6s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.9;0;0.9" dur="2.6s" repeatCount="indefinite" />
          </circle>
          <circle cx="158" cy="122" r="2.4" fill="#ffd36b" filter="url(#orb-glow)" />
        </g>
      </g>
      <circle cx="100" cy="100" r="32" fill="url(#orb-core)" />
    </g>
  )
}

function Tawaf() {
  const rings = [
    { r: 34, n: 22, dur: 26 },
    { r: 48, n: 32, dur: 34 },
    { r: 62, n: 44, dur: 44 },
    { r: 76, n: 56, dur: 56 },
    { r: 90, n: 68, dur: 70 },
  ]
  return (
    <g>
      <circle cx="100" cy="100" r="97" fill="none" stroke="var(--orb-line)" strokeWidth="0.6" />
      {/* Start line from the Black Stone corner */}
      <line x1="88" y1="112" x2="30" y2="170" stroke="#d9b25f" strokeWidth="0.9" strokeDasharray="2 2" opacity="0.7" />
      {rings.map((ring, k) => (
        <g key={ring.r}>
          {spin(ring.dur)}
          {Array.from({ length: ring.n }, (_, i) => {
            const a = (i / ring.n) * Math.PI * 2 + k * 0.4
            const wobble = ((i * 37) % 7) - 3
            return (
              <circle
                key={i}
                cx={100 + Math.cos(a) * (ring.r + wobble * 0.6)}
                cy={100 + Math.sin(a) * (ring.r + wobble * 0.6)}
                r={1.5}
                fill={i % 5 === 0 ? 'var(--orb-a)' : 'var(--orb-people)'}
              />
            )
          })}
        </g>
      ))}
      {/* The Kaaba with its golden band, the Black Stone at the eastern corner */}
      <g transform="rotate(-12 100 100)">
        <rect x="86" y="86" width="28" height="28" rx="1.5" fill="#0b0b0d" stroke="#3a3326" />
        <rect x="86" y="93" width="28" height="3.2" fill="#d9b25f" />
        <rect x="104" y="104" width="5" height="9" fill="#c9a24f" opacity="0.8" />
      </g>
      <circle cx="88.6" cy="111.6" r="2" fill="#d9b25f" filter="url(#orb-glow)" />
    </g>
  )
}

const SCENE_NODES: Record<OrbitSceneId, () => ReactNode> = {
  atom: () => <Atom />,
  moon: () => <EarthMoon />,
  sun: () => <SolarSystem />,
  galaxy: () => <Galaxy />,
  tawaf: () => <Tawaf />,
}

export function OrbitScene({
  id,
  paused = false,
  className = 'orbit-svg',
}: {
  id: OrbitSceneId
  paused?: boolean
  className?: string
}) {
  const ref = useRef<SVGSVGElement>(null)
  // SMIL animations run on the SVG's own clock: pausing the clock freezes every orbit at once
  useEffect(() => {
    const svg = ref.current
    if (!svg) return
    if (paused) svg.pauseAnimations()
    else svg.unpauseAnimations()
  }, [paused, id])
  return (
    <svg ref={ref} className={className} viewBox="0 0 200 200" role="img" aria-label={ORBIT_SCENES.find((s) => s.id === id)?.caption}>
      <Defs />
      {SCENE_NODES[id]()}
    </svg>
  )
}

/** Cycling scene index (shared by the explore card and the TV slide). */
export function useOrbitCycle(intervalMs = SCENE_MS, paused = false) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => setIndex((i) => (i + 1) % ORBIT_SCENES.length), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs, paused, index])
  return [index, setIndex] as const
}

/** Explore-mode card: a journey from the atom to the ṭawāf. Pausable, steppable, expandable. */
export function OrbitsCard({ onClose }: { onClose: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [paused, setPaused] = useState(false)
  const [index, setIndex] = useOrbitCycle(SCENE_MS, paused)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [circuit, setCircuit] = useState(1)
  const scene = ORBIT_SCENES[index]

  const go = useCallback(
    (step: 1 | -1) => {
      setDirection(step)
      setIndex((i) => (i + step + ORBIT_SCENES.length) % ORBIT_SCENES.length)
    },
    [setIndex],
  )

  // Ṭawāf circuit counter, 1..7, following the inner ring (26 s per circuit)
  useEffect(() => {
    if (scene.id !== 'tawaf' || paused) return
    const id = window.setInterval(() => setCircuit((c) => (c % 7) + 1), 26_000 / 7)
    return () => window.clearInterval(id)
  }, [paused, scene.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'p' || e.key === 'P') setPaused((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  const verse = ORBIT_VERSES[0]

  return (
    <div className={`orbits-card ${expanded ? 'is-expanded' : ''} ${paused ? 'is-paused' : ''}`} role="dialog" aria-label="Every system in its orbit">
      <div className="orbits-head">
        <div>
          <p className="eyebrow">Kullun fī falak</p>
          <p className="orbits-sub">Each, in an orbit, is swimming</p>
        </div>
        <div className="orbits-actions">
          <button type="button" className="icon-chip" onClick={() => setExpanded((v) => !v)} title={expanded ? 'Shrink' : 'Expand'}>
            {expanded ? '⤡' : '⤢'}
          </button>
          <button type="button" className="icon-chip" onClick={onClose} title="Close (O)">
            ✕
          </button>
        </div>
      </div>

      <div className="orbits-stage">
        <div className={`orbits-scene ${direction > 0 ? 'zoom-out' : 'zoom-in'}`} key={scene.id}>
          <OrbitScene id={scene.id} paused={paused} />
          {scene.id === 'tawaf' ? <span className="orbits-circuit">Circuit {circuit} of 7</span> : null}
        </div>
        <div className="orbits-label">
          <strong>{scene.title}</strong>
          <span lang="ar">{scene.arabic}</span>
          <small>{scene.caption}</small>
        </div>
        <dl className="orbits-facts">
          <div>
            <dt>Centre</dt>
            <dd>{scene.centre}</dd>
          </div>
          <div>
            <dt>Scale</dt>
            <dd>{scene.scale}</dd>
          </div>
          <div>
            <dt>One turn</dt>
            <dd>{scene.period}</dd>
          </div>
        </dl>
      </div>

      <div className="orbits-transport">
        <button type="button" className="icon-chip" onClick={() => go(-1)} title="Previous scale (←)" aria-label="Previous">
          ‹
        </button>
        <button
          type="button"
          className="orbits-play"
          onClick={() => setPaused((v) => !v)}
          aria-pressed={!paused}
          title={paused ? 'Play (P)' : 'Pause (P)'}
        >
          {paused ? (
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect x="3.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" />
              <rect x="9.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" />
            </svg>
          )}
          {paused ? 'Play' : 'Pause'}
        </button>
        <button type="button" className="icon-chip" onClick={() => go(1)} title="Next scale (→)" aria-label="Next">
          ›
        </button>
      </div>

      <div className="orbits-picker" role="tablist">
        {ORBIT_SCENES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            onClick={() => {
              setDirection(i >= index ? 1 : -1)
              setIndex(i)
            }}
          >
            <span className="orbits-pip">
              {i === index ? <span className="orbits-pip-fill" key={`${s.id}-${paused}`} style={{ animationDuration: `${SCENE_MS}ms` }} /> : null}
            </span>
            {s.title}
          </button>
        ))}
      </div>

      <blockquote className="orbits-verse">
        <p lang="ar" dir="rtl">
          {verse.ar}
        </p>
        <p>
          “{verse.en}” <cite>— {verse.ref}</cite>
        </p>
        {expanded
          ? ORBIT_VERSES.slice(1).map((v) => (
              <p key={v.ref} className="orbits-more">
                <span lang="ar" dir="rtl">
                  {v.ar}
                </span>
                “{v.en}” <cite>— {v.ref}</cite>
              </p>
            ))
          : null}
      </blockquote>
    </div>
  )
}
