import { Canvas } from '@react-three/fiber'
import { useEffect, useRef, useState, type CSSProperties, type ComponentProps } from 'react'
import * as THREE from 'three'
import { PERIODS } from '../lib/periods'
import { NobleMark } from '../components/Icons'
import {
  GlobeScene,
  type GlobeHandle,
  type GlobeLayers,
  type GlobeSurfaceMode,
  type HoveredCityInfo,
} from './GlobeScene'

type BaseSceneProps = Omit<
  ComponentProps<typeof GlobeScene>,
  'selectedBadgeRef' | 'hoverBadgeRef' | 'flareRef' | 'onHoverCity'
>

export function PrayerGlobe(props: BaseSceneProps) {
  const selectedBadgeRef = useRef<HTMLDivElement | null>(null)
  const hoverBadgeRef = useRef<HTMLDivElement | null>(null)
  const flareRef = useRef<HTMLDivElement | null>(null)
  const [hovered, setHovered] = useState<HoveredCityInfo>(null)
  const [ready, setReady] = useState(false)
  // Never hold the splash longer than 12 s, even if the Earth texture fails to load
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 12_000)
    return () => window.clearTimeout(id)
  }, [])
  // Phones: cap pixel density; the sky, cloud and Earth shaders are per-pixel work
  const [maxDpr] = useState(() => (window.matchMedia('(max-width: 760px)').matches ? 1.5 : 2))

  const selectedPeriodInfo = PERIODS[props.selectedPeriod]
  const hoveredPeriodInfo = hovered ? PERIODS[hovered.period] : null

  return (
    <>
      <Canvas
        className="globe-canvas"
        camera={{ position: [0, 0.26, 4.35], fov: 32, near: 0.05, far: 180 }}
        dpr={[1, maxDpr]}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.NoToneMapping,
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping
          gl.outputColorSpace = THREE.SRGBColorSpace
          gl.setClearColor(0x000000, 0)
        }}
      >
        <GlobeScene
          {...props}
          selectedBadgeRef={selectedBadgeRef}
          hoverBadgeRef={hoverBadgeRef}
          flareRef={flareRef}
          onHoverCity={setHovered}
          onReady={() => setReady(true)}
        />
      </Canvas>

      <div className={`globe-splash ${ready ? 'is-ready' : ''}`} aria-hidden={ready}>
        <div className="splash-mark">
          <NobleMark size={84} />
          <span className="splash-orbit" />
        </div>
        <p className="splash-title">Noble Salah</p>
        <p className="splash-sub">Preparing the living Earth…</p>
      </div>

      {/* Lens flare: positioned every frame along the sun -> screen-centre axis */}
      <div ref={flareRef} className="lens-flare" aria-hidden="true">
        <span className="flare-bloom" data-t="0" />
        <span className="flare-hex" data-t="0.62" />
        <span className="flare-dot" data-t="0.9" />
        <span className="flare-hex small" data-t="1.25" />
      </div>

      {/* Projected Screen-Space Overlays (0 GC, React-19 safe) */}
      <div className="globe-pins" aria-hidden="true">
        <div
          ref={selectedBadgeRef}
          className="pin pin-selected"
          style={{ '--pin-color': selectedPeriodInfo.color } as CSSProperties}
        >
          <span className="pin-dot" />
          <span>{props.selected.name}</span>
          <span className="pin-period">{selectedPeriodInfo.label}</span>
        </div>

        <div
          ref={hoverBadgeRef}
          className="pin pin-hover"
          style={
            {
              '--pin-color': hoveredPeriodInfo?.color ?? '#d7b56d',
            } as CSSProperties
          }
        >
          {hovered ? (
            <>
              <span className="pin-dot" />
              <span>{hovered.place.name}</span>
              <span className="pin-period">{hoveredPeriodInfo?.label}</span>
            </>
          ) : null}
        </div>
      </div>
    </>
  )
}

export type { GlobeHandle, GlobeLayers, GlobeSurfaceMode }
export {
  DEFAULT_LAND_DOTS,
  DEFAULT_LAYERS,
  type FlyTarget,
  type GlobeFraming,
  type LandDots,
  type RippleSource,
} from './GlobeScene'
