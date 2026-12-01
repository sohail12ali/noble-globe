import { Canvas } from '@react-three/fiber'
import { useRef, useState, type CSSProperties, type ComponentProps } from 'react'
import * as THREE from 'three'
import { PERIODS } from '../lib/periods'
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

  const selectedPeriodInfo = PERIODS[props.selectedPeriod]
  const hoveredPeriodInfo = hovered ? PERIODS[hovered.period] : null

  return (
    <>
      <Canvas
        className="globe-canvas"
        camera={{ position: [0, 0.26, 4.35], fov: 32, near: 0.05, far: 180 }}
        dpr={[1, 2]}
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
        />
      </Canvas>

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
export { DEFAULT_LAYERS, type FlyTarget, type GlobeFraming, type RippleSource } from './GlobeScene'
