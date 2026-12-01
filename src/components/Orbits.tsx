import { useEffect, useState, type ReactNode } from 'react'

/**
 * "Kullun fī falak": from the atom to the galaxy to the ṭawāf, everything turns around
 * the centre assigned to it. Five animated SVG scenes share one 200x200 canvas.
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

export const ORBIT_SCENES: { id: OrbitSceneId; title: string; arabic: string; caption: string }[] = [
  { id: 'atom', title: 'The Atom', arabic: 'الذرّة', caption: 'Electrons around their nucleus' },
  { id: 'moon', title: 'Earth & Moon', arabic: 'القمر', caption: 'The Moon around the Earth, every 27.3 days' },
  { id: 'sun', title: 'The Sun', arabic: 'الشمس', caption: 'Earth and the planets around the Sun' },
  { id: 'galaxy', title: 'The Galaxy', arabic: 'المجرّة', caption: 'The Sun around the galactic centre, every ~230 million years' },
  { id: 'tawaf', title: 'The Ṭawāf', arabic: 'الطواف', caption: 'Hearts and feet around the Kaaba, counter-clockwise like the Moon and the planets' },
]

const spin = (dur: number, reverse = true) => (
  <animateTransform
    attributeName="transform"
    type="rotate"
    from="0 100 100"
    to={`${reverse ? -360 : 360} 100 100`}
    dur={`${dur}s`}
    repeatCount="indefinite"
  />
)

function Atom() {
  const orbit = 'M 30,100 a 70,24 0 1,0 140,0 a 70,24 0 1,0 -140,0'
  return (
    <g>
      {[0, 60, 120].map((angle, i) => (
        <g key={angle} transform={`rotate(${angle} 100 100)`}>
          <path d={orbit} fill="none" stroke="var(--orb-line)" strokeWidth="0.8" />
          <circle r="4" fill="var(--orb-a)">
            <animateMotion path={orbit} dur={`${2.4 + i * 0.7}s`} repeatCount="indefinite" begin={`${-i * 0.6}s`} />
          </circle>
        </g>
      ))}
      <circle cx="100" cy="100" r="10" fill="var(--orb-core)" />
      <circle cx="96" cy="97" r="4" fill="var(--orb-b)" opacity="0.9" />
      <circle cx="104" cy="103" r="4" fill="var(--orb-a)" opacity="0.8" />
    </g>
  )
}

function EarthMoon() {
  return (
    <g>
      <circle cx="100" cy="100" r="70" fill="none" stroke="var(--orb-line)" strokeDasharray="2 4" />
      <defs>
        <radialGradient id="orb-earth" cx="38%" cy="35%">
          <stop offset="0" stopColor="#8fd3ff" />
          <stop offset="0.6" stopColor="#2c6fd6" />
          <stop offset="1" stopColor="#0a1e48" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="26" fill="url(#orb-earth)" />
      <path d="M86 88c6-4 13-2 15 3s8 4 9 9-6 9-11 7-10 1-13-4 0-11 0-15z" fill="#4f9a5d" opacity="0.75" />
      <g>
        {spin(9)}
        <circle cx="170" cy="100" r="7" fill="#d9d6cf" />
        <path d="M170 93a7 7 0 0 1 0 14a5 7 0 0 0 0-14z" fill="#1a1c26" opacity="0.65" />
      </g>
    </g>
  )
}

function SolarSystem() {
  const planets = [
    { r: 28, size: 2.6, color: '#c9b9a6', dur: 3 },
    { r: 42, size: 3.6, color: '#f0c27b', dur: 5 },
    { r: 58, size: 4, color: '#5aa2ff', dur: 8, moon: true },
    { r: 72, size: 3.2, color: '#e0714b', dur: 12 },
    { r: 90, size: 7, color: '#e6c79a', dur: 22 },
  ]
  return (
    <g>
      <defs>
        <radialGradient id="orb-sun">
          <stop offset="0" stopColor="#fff6d8" />
          <stop offset="0.45" stopColor="#ffc54d" />
          <stop offset="1" stopColor="#ff8a1f" stopOpacity="0" />
        </radialGradient>
      </defs>
      {planets.map((p) => (
        <circle key={p.r} cx="100" cy="100" r={p.r} fill="none" stroke="var(--orb-line)" strokeWidth="0.7" />
      ))}
      <circle cx="100" cy="100" r="22" fill="url(#orb-sun)" />
      <circle cx="100" cy="100" r="10" fill="#ffe7a3" />
      {planets.map((p) => (
        <g key={`p${p.r}`}>
          {spin(p.dur)}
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
  const stars: { x: number; y: number; r: number; o: number }[] = []
  let seed = 7
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let arm = 0; arm < 4; arm++) {
    for (let i = 0; i < 70; i++) {
      const t = i / 70
      const theta = arm * (Math.PI / 2) + t * 4.2
      const rad = 8 + t * 86
      const jitter = (rand() - 0.5) * (6 + t * 14)
      stars.push({
        x: 100 + Math.cos(theta) * rad + jitter,
        y: 100 + Math.sin(theta) * rad * 0.92 + (rand() - 0.5) * 6,
        r: 0.5 + rand() * 1.3,
        o: 0.35 + rand() * 0.65,
      })
    }
  }
  return stars
})()

function Galaxy() {
  return (
    <g>
      <defs>
        <radialGradient id="orb-core">
          <stop offset="0" stopColor="#fff3d6" />
          <stop offset="0.35" stopColor="#f1c98a" stopOpacity="0.8" />
          <stop offset="1" stopColor="#6a5bd1" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g>
        {spin(60)}
        {GALAXY_STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={i % 7 === 0 ? '#ffd7a0' : '#cfd8ff'} opacity={s.o} />
        ))}
        {/* our Sun, two-thirds of the way out on a minor arm */}
        <circle cx="160" cy="118" r="2.6" fill="#ffd36b">
          <animate attributeName="r" values="2.2;3.4;2.2" dur="2.4s" repeatCount="indefinite" />
        </circle>
      </g>
      <circle cx="100" cy="100" r="30" fill="url(#orb-core)" />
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
      <circle cx="100" cy="100" r="96" fill="none" stroke="var(--orb-line)" strokeWidth="0.6" />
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
      {/* The Kaaba with its golden band (hizām) */}
      <g transform="rotate(-12 100 100)">
        <rect x="86" y="86" width="28" height="28" rx="1.5" fill="#0b0b0d" stroke="#3a3326" />
        <rect x="86" y="93" width="28" height="3.2" fill="#d9b25f" />
        <rect x="104" y="104" width="5" height="9" fill="#c9a24f" opacity="0.8" />
      </g>
    </g>
  )
}

export function OrbitScene({ id }: { id: OrbitSceneId }) {
  const scenes: Record<OrbitSceneId, ReactNode> = {
    atom: <Atom />,
    moon: <EarthMoon />,
    sun: <SolarSystem />,
    galaxy: <Galaxy />,
    tawaf: <Tawaf />,
  }
  return (
    <svg className="orbit-svg" viewBox="0 0 200 200" role="img" aria-label={ORBIT_SCENES.find((s) => s.id === id)?.caption}>
      {scenes[id]}
    </svg>
  )
}

/** Cycling scene index (shared by the explore card and the TV slide). */
export function useOrbitCycle(intervalMs = 7000, paused = false) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => setIndex((i) => (i + 1) % ORBIT_SCENES.length), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs, paused])
  return [index, setIndex] as const
}

/** Explore-mode overlay card: expandable, closable, with scene picker. */
export function OrbitsCard({ onClose }: { onClose: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [paused, setPaused] = useState(false)
  const [index, setIndex] = useOrbitCycle(7000, paused)
  const scene = ORBIT_SCENES[index]
  const verse = ORBIT_VERSES[0]

  return (
    <div className={`orbits-card ${expanded ? 'is-expanded' : ''}`} role="dialog" aria-label="Every system in its orbit">
      <div className="orbits-head">
        <p className="eyebrow">Kullun fī falak · Each in an orbit</p>
        <div className="orbits-actions">
          <button type="button" className="icon-chip" onClick={() => setPaused((v) => !v)} title={paused ? 'Resume' : 'Pause'}>
            {paused ? '▶' : '❚❚'}
          </button>
          <button type="button" className="icon-chip" onClick={() => setExpanded((v) => !v)} title={expanded ? 'Shrink' : 'Expand'}>
            {expanded ? '⤡' : '⤢'}
          </button>
          <button type="button" className="icon-chip" onClick={onClose} title="Close (O)">
            ✕
          </button>
        </div>
      </div>

      <div className="orbits-stage" key={scene.id}>
        <OrbitScene id={scene.id} />
        <div className="orbits-label">
          <strong>{scene.title}</strong>
          <span lang="ar">{scene.arabic}</span>
          <small>{scene.caption}</small>
        </div>
      </div>

      <div className="orbits-picker" role="tablist">
        {ORBIT_SCENES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            onClick={() => {
              setIndex(i)
              setPaused(true)
            }}
          >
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
