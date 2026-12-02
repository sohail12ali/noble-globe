import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import type { Place } from '../lib/cities'
import {
  KAABA,
  greatCircleArc,
  latLngToVector,
  subsolarCoordinates,
  sunVector,
  vectorToLatLng,
  yawToFace,
} from '../lib/geo'
import { PERIOD_IDS, PERIODS, type PeriodId } from '../lib/periods'
import type { PrayerBounds } from '../lib/prayerField'
import type { WorldCities } from '../lib/worldCities'
import { CityLights, Clouds, DeepSky, MoonOrbit, SunAndMoon, type SharedPrayerUniforms } from './Celestial'
import {
  atmosphereFragment,
  atmosphereVertex,
  globeFragment,
  globeVertex,
  qiblaArcFragment,
  qiblaArcVertex,
} from './shaders'

const _world = new THREE.Vector3()
const _cameraDir = new THREE.Vector3()
const _sun = new THREE.Vector3()
const _sunWorld = new THREE.Vector3()
const _proj = new THREE.Vector3()

/** Closest the camera may come, and far enough to frame the Earth-Moon system and the Sun. */
export const MIN_ZOOM = 1.3
export const MAX_ZOOM = 24
const clampZoom = (z: number) => THREE.MathUtils.clamp(z, MIN_ZOOM, MAX_ZOOM)

export type GlobeSurfaceMode = 'earth' | 'sacred' | 'astrolabe'

export type GlobeLayers = {
  qiblaArc: boolean
  adhanWaves: boolean
  graticule: boolean
  cities: boolean
  subsolar: boolean
  cityLights: boolean
  clouds: boolean
  sky: boolean
  ripples: boolean
}

export const DEFAULT_LAYERS: GlobeLayers = {
  qiblaArc: true,
  adhanWaves: true,
  graticule: false,
  cities: true,
  subsolar: false,
  cityLights: true,
  clouds: true,
  sky: true,
  ripples: true,
}

/** A city where the adhan has just begun: drawn as expanding rings on the surface. */
export type RippleSource = { lat: number; lng: number; period: PeriodId; strength: number }

/** Where the globe sits on screen and how far the camera is (world units). */
export type GlobeFraming = { x: number; y: number; zoom: number }

/** Dotted land: continents drawn as a grid of prayer-coloured dots. */
export type LandDots = {
  on: boolean
  /** Spacing between dots, degrees of arc (smaller = denser) */
  step: number
  /** Dot diameter as a fraction of the spacing */
  size: number
  /** How much of the underlying map shows between dots, 0..1 */
  base: number
  /** Faint dots over the oceans too */
  ocean: boolean
}

export const DEFAULT_LAND_DOTS: LandDots = { on: false, step: 1.4, size: 0.62, base: 0.18, ocean: false }

export type FlyTarget = { lat: number; lng: number; zoom?: number; nonce: number }

export type GlobeHandle = {
  zoom: (direction: number) => void
  faceKaaba: () => void
  resetTilt: () => void
}

export type HoveredCityInfo = {
  place: Place
  period: PeriodId
} | null

type SceneProps = {
  now: Date
  places: Place[]
  selected: Place
  savedIds: Set<string>
  markerPeriod: Record<string, PeriodId>
  highlight: PeriodId | null
  selectedPeriod: PeriodId
  spin: boolean
  compact: boolean
  zenMode: boolean
  surfaceMode: GlobeSurfaceMode
  layers: GlobeLayers
  field: PrayerBounds | null
  world: WorldCities | null
  ripples: RippleSource[]
  framing?: GlobeFraming
  flyTo?: FlyTarget | null
  spinSpeed?: number
  /** Per-prayer layer opacity, Fajr..Isha, 0..1 */
  bandOpacity?: number[]
  /** Dot-matrix land rendering (Dotted land) */
  landDots?: LandDots
  /** Strength of the westward-flowing colour waves, 0..1 */
  flow?: number
  focusNonce: number
  zoomRef: { current: GlobeHandle | null }
  selectedBadgeRef: RefObject<HTMLDivElement | null>
  hoverBadgeRef: RefObject<HTMLDivElement | null>
  flareRef: RefObject<HTMLDivElement | null>
  onHoverCity: (info: HoveredCityInfo) => void
  onSelect: (place: Place) => void
  onPick: (lat: number, lng: number) => void
  /** Fired once the Earth texture is in and a frame has been drawn with it */
  onReady?: () => void
}

export function GlobeScene({
  now,
  places,
  selected,
  savedIds,
  markerPeriod,
  highlight,
  selectedPeriod,
  spin,
  compact,
  zenMode,
  surfaceMode,
  layers,
  field,
  world,
  ripples,
  framing,
  flyTo,
  spinSpeed = 0.065,
  bandOpacity,
  flow = 0,
  landDots,
  focusNonce,
  zoomRef,
  selectedBadgeRef,
  hoverBadgeRef,
  flareRef,
  onHoverCity,
  onSelect,
  onPick,
  onReady,
}: SceneProps) {
  const readyRef = useRef<'waiting' | 'textured' | 'done'>('waiting')
  const gl = useThree((state) => state.gl)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const group = useRef<THREE.Group>(null)
  const hoveredRef = useRef<Place | null>(null)

  const simTimeMsRef = useRef(0)
  useEffect(() => {
    simTimeMsRef.current = now.getTime()
  }, [now])

  const placeholder = useMemo(() => {
    const texture = new THREE.DataTexture(new Uint8Array([18, 22, 38, 255]), 1, 1)
    texture.colorSpace = THREE.NoColorSpace
    texture.needsUpdate = true
    return texture
  }, [])

  const boundsBuiltAt = useRef(0)
  const material = useMemo(() => {
    const next = new THREE.ShaderMaterial({
      uniforms: {
        uBounds: { value: placeholder },
        uEarth: { value: placeholder },
        uHasBounds: { value: 0 },
        uHasEarth: { value: 0 },
        uBoundRows: { value: 1 },
        uMinutes: { value: 0 },
        uColors: { value: PERIOD_IDS.map((id) => new THREE.Color(PERIODS[id].color)) },
        uHighlight: { value: -1 },
        uSun: { value: new THREE.Vector3(1, 0, 0) },
        uSunWorld: { value: new THREE.Vector3(1, 0, 0) },
        uGold: { value: new THREE.Color('#e6c98a') },
        uSunrise: { value: new THREE.Color('#ffd27a') },
        uSunset: { value: new THREE.Color('#ff5a3c') },
        uMode: { value: 0 },
        uShowWaves: { value: 1 },
        uShowGrid: { value: 1 },
        uTime: { value: 0 },
        uVeil: { value: 0.7 },
        uBandOpacity: { value: [1, 1, 1, 1, 1, 1] },
        uFlow: { value: 0 },
        uDots: { value: 0 },
        uDotStep: { value: 1.4 },
        uDotSize: { value: 0.62 },
        uDotBase: { value: 0.18 },
        uDotOcean: { value: 0 },
        uRippleDir: { value: Array.from({ length: 12 }, () => new THREE.Vector3(1, 0, 0)) },
        uRippleMeta: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) },
        uRippleCount: { value: 0 },
      },
      vertexShader: globeVertex,
      fragmentShader: globeFragment,
    })
    next.toneMapped = false
    return next
  }, [placeholder])

  const shared = useMemo<SharedPrayerUniforms>(() => {
    const u = material.uniforms
    return {
      uBounds: u.uBounds,
      uBoundRows: u.uBoundRows,
      uHasBounds: u.uHasBounds,
      uMinutes: u.uMinutes,
      uColors: u.uColors,
      uSun: u.uSun,
      uHighlight: u.uHighlight,
      uTime: u.uTime,
    } as SharedPrayerUniforms
  }, [material])

  const atmosphere = useMemo(() => {
    const next = new THREE.ShaderMaterial({
      uniforms: {
        uSunWorld: { value: new THREE.Vector3(1, 0, 0) },
        uAccent: { value: new THREE.Color(PERIODS.isha.color) },
      },
      vertexShader: atmosphereVertex,
      fragmentShader: atmosphereFragment,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
    return next
  }, [])

  const sphere = useMemo(() => new THREE.SphereGeometry(1, 288, 144), [])
  const halo = useMemo(() => new THREE.SphereGeometry(1.062, 96, 56), [])

  const baseZoom = framing?.zoom ?? (compact ? 3.65 : zenMode ? 3.95 : 4.35)
  const targetZoom = useRef(baseZoom)
  const motion = useRef({
    dragging: false,
    dragged: false,
    moved: 0,
    vel: 0,
    idleUntil: 0,
    lastX: 0,
    lastY: 0,
    lastMove: 0,
  })
  const focus = useRef({ active: false, yaw: 0, pitch: 0.22 })
  const [opening] = useState(() => ({
    yaw: yawToFace(selected.lat, selected.lng),
    pitch: 0.22,
  }))

  useLayoutEffect(() => {
    if (!group.current) return
    group.current.rotation.y = opening.yaw
    group.current.rotation.x = opening.pitch
    // Start at the framed distance instead of easing out from the default camera
    camera.position.z = targetZoom.current
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening])

  useEffect(() => {
    focus.current.active = true
    focus.current.yaw = yawToFace(selected.lat, selected.lng)
    focus.current.pitch = THREE.MathUtils.clamp(0.32 - selected.lat * 0.0085, -0.52, 0.66)
    motion.current.vel = 0
  }, [focusNonce, selected.lat, selected.lng])

  useEffect(() => {
    const canvas = gl.domElement
    const pointers = new Map<number, { x: number; y: number }>()
    let pinch = 0
    canvas.style.touchAction = 'none'

    const onDown = (event: PointerEvent) => {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 1) {
        motion.current.dragging = true
        motion.current.moved = 0
        motion.current.lastX = event.clientX
        motion.current.lastY = event.clientY
        motion.current.lastMove = performance.now()
        focus.current.active = false
        canvas.style.cursor = 'grabbing'
      }
    }

    const onMove = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId) || !group.current) return
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size >= 2) {
        const [a, b] = [...pointers.values()]
        const dist = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch > 0) {
          targetZoom.current = clampZoom(targetZoom.current * Math.exp(-(dist - pinch) * 0.004))
        }
        pinch = dist
        return
      }
      const dx = event.clientX - motion.current.lastX
      const dy = event.clientY - motion.current.lastY
      motion.current.moved += Math.abs(dx) + Math.abs(dy)
      if (motion.current.moved < 4) return
      const nowPerf = performance.now()
      const dt = Math.max(0.016, (nowPerf - motion.current.lastMove) / 1000)
      const zoomScale = THREE.MathUtils.clamp(camera.position.z / 4.35, 0.25, 1.4)
      const yaw = dx * 0.0052 * zoomScale
      group.current.rotation.y += yaw
      group.current.rotation.x = THREE.MathUtils.clamp(
        group.current.rotation.x + dy * 0.0028 * zoomScale,
        -0.82,
        0.82,
      )
      motion.current.vel = yaw / dt
      motion.current.lastX = event.clientX
      motion.current.lastY = event.clientY
      motion.current.lastMove = nowPerf
    }

    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId)
      pinch = 0
      if (pointers.size > 0) return
      if (motion.current.moved > 5) {
        motion.current.dragged = true
        motion.current.idleUntil = performance.now() + 3200
        window.setTimeout(() => {
          motion.current.dragged = false
        }, 50)
      } else {
        motion.current.vel = 0
      }
      motion.current.dragging = false
      motion.current.moved = 0
      canvas.style.cursor = 'grab'
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      targetZoom.current = clampZoom(targetZoom.current * Math.exp(event.deltaY * 0.0011))
    }

    canvas.style.cursor = 'grab'
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [camera, gl])

  useEffect(() => {
    zoomRef.current = {
      zoom(direction: number) {
        targetZoom.current = clampZoom(targetZoom.current * Math.exp(direction * 0.28))
      },
      faceKaaba() {
        focus.current.active = true
        focus.current.yaw = yawToFace(KAABA.lat, KAABA.lng)
        focus.current.pitch = THREE.MathUtils.clamp(0.32 - KAABA.lat * 0.0085, -0.52, 0.66)
        motion.current.vel = 0
      },
      resetTilt() {
        focus.current.active = true
        focus.current.yaw = yawToFace(selected.lat, selected.lng)
        focus.current.pitch = 0.18
        targetZoom.current = baseZoom
        motion.current.vel = 0
      },
    }
    return () => {
      zoomRef.current = null
    }
  }, [baseZoom, selected.lat, selected.lng, zoomRef])

  useEffect(() => {
    const loader = new THREE.TextureLoader()
    let earth: THREE.Texture | null = null
    loader.load(`${import.meta.env.BASE_URL}textures/earth.jpg`, (texture) => {
      texture.colorSpace = THREE.NoColorSpace
      texture.anisotropy = gl.capabilities.getMaxAnisotropy()
      texture.wrapS = THREE.ClampToEdgeWrapping
      texture.wrapT = THREE.ClampToEdgeWrapping
      texture.magFilter = THREE.LinearFilter
      texture.minFilter = THREE.LinearMipmapLinearFilter
      texture.generateMipmaps = true
      texture.needsUpdate = true
      earth = texture
      material.uniforms.uEarth.value = texture
      material.uniforms.uHasEarth.value = 1
      if (readyRef.current === 'waiting') readyRef.current = 'textured'
    })
    return () => {
      earth?.dispose()
    }
  }, [gl, material])

  useEffect(() => {
    targetZoom.current = baseZoom
  }, [baseZoom])

  useEffect(() => {
    if (!field) return
    {
      const texture = new THREE.DataTexture(
        field.data,
        field.width,
        field.height,
        THREE.RedFormat,
        THREE.FloatType,
      )
      texture.colorSpace = THREE.NoColorSpace
      texture.wrapS = THREE.ClampToEdgeWrapping
      texture.wrapT = THREE.ClampToEdgeWrapping
      texture.magFilter = THREE.NearestFilter
      texture.minFilter = THREE.NearestFilter
      texture.generateMipmaps = false
      texture.flipY = false
      texture.needsUpdate = true
      const previous = material.uniforms.uBounds.value as THREE.Texture
      material.uniforms.uBounds.value = texture
      material.uniforms.uBoundRows.value = field.height
      material.uniforms.uHasBounds.value = 1
      boundsBuiltAt.current = field.builtAt
      if (previous && previous !== placeholder) previous.dispose()
    }
  }, [field, material, placeholder])

  // Adhan ripples from cities whose call has just begun
  useEffect(() => {
    const list = layers.ripples ? ripples.slice(0, 12) : []
    const dirs = material.uniforms.uRippleDir.value as THREE.Vector3[]
    const meta = material.uniforms.uRippleMeta.value as THREE.Vector3[]
    list.forEach((r, i) => {
      dirs[i].copy(latLngToVector(r.lat, r.lng)).normalize()
      meta[i].set(r.strength, PERIOD_IDS.indexOf(r.period), (i * 0.37) % 1)
    })
    material.uniforms.uRippleCount.value = list.length
  }, [layers.ripples, material, ripples])

  useEffect(() => {
    if (!flyTo) return
    focus.current.active = true
    focus.current.yaw = yawToFace(flyTo.lat, flyTo.lng)
    focus.current.pitch = THREE.MathUtils.clamp(0.32 - flyTo.lat * 0.0085, -0.52, 0.66)
    if (flyTo.zoom) targetZoom.current = flyTo.zoom
    motion.current.vel = 0
  }, [flyTo])

  useEffect(() => {
    const d = landDots ?? DEFAULT_LAND_DOTS
    material.uniforms.uDots.value = d.on ? 1 : 0
    material.uniforms.uDotStep.value = d.step
    material.uniforms.uDotSize.value = d.size
    material.uniforms.uDotBase.value = d.base
    material.uniforms.uDotOcean.value = d.ocean ? 1 : 0
  }, [landDots, material])

  useEffect(() => {
    material.uniforms.uBandOpacity.value = bandOpacity ?? [1, 1, 1, 1, 1, 1]
    material.uniforms.uFlow.value = flow
  }, [bandOpacity, flow, material])

  useEffect(() => {
    material.uniforms.uHighlight.value = highlight ? PERIOD_IDS.indexOf(highlight) : -1
  }, [highlight, material])

  useEffect(() => {
    material.uniforms.uMode.value = surfaceMode === 'earth' ? 0 : surfaceMode === 'sacred' ? 1 : 2
  }, [material, surfaceMode])

  useEffect(() => {
    material.uniforms.uShowWaves.value = layers.adhanWaves ? 1 : 0
    material.uniforms.uShowGrid.value = layers.graticule ? 1 : 0
  }, [layers.adhanWaves, layers.graticule, material])

  useEffect(() => {
    atmosphere.uniforms.uAccent.value.set(PERIODS[selectedPeriod].color)
  }, [atmosphere, selectedPeriod])

  const selectedLocalPos = useMemo(
    () => latLngToVector(selected.lat, selected.lng, 1.045),
    [selected.lat, selected.lng],
  )

  const targetGroupX = framing?.x ?? (compact || zenMode ? 0 : -0.54)
  const targetGroupY = framing?.y ?? (compact ? 0.56 : 0.04)

  useFrame((_, rawDelta) => {
    if (readyRef.current === 'textured') {
      readyRef.current = 'done'
      // Let this frame reach the screen before lifting the splash
      requestAnimationFrame(() => onReady?.())
    }
    const delta = Math.min(rawDelta, 0.1)
    const globe = group.current
    if (!globe) return

    // Smooth camera zoom & stage centering
    camera.position.z += (targetZoom.current - camera.position.z) * (1 - Math.exp(-8.5 * delta))
    globe.position.x += (targetGroupX - globe.position.x) * (1 - Math.exp(-6.0 * delta))
    globe.position.y += (targetGroupY - globe.position.y) * (1 - Math.exp(-6.0 * delta))

    if (focus.current.active && !motion.current.dragging) {
      const yawDelta = Math.atan2(
        Math.sin(focus.current.yaw - globe.rotation.y),
        Math.cos(focus.current.yaw - globe.rotation.y),
      )
      const pitchDelta = focus.current.pitch - globe.rotation.x
      const ease = 1 - Math.exp(-3.8 * delta)
      globe.rotation.y += yawDelta * ease
      globe.rotation.x += pitchDelta * ease
      if (Math.abs(yawDelta) < 0.003 && Math.abs(pitchDelta) < 0.003) focus.current.active = false
    } else if (!motion.current.dragging) {
      globe.rotation.y += motion.current.vel * delta
      motion.current.vel *= Math.exp(-2.8 * delta)
      if (spin && performance.now() > motion.current.idleUntil && Math.abs(motion.current.vel) < 0.02) {
        globe.rotation.y += delta * spinSpeed
      }
    }

    globe.updateMatrixWorld()

    const simDate = new Date(simTimeMsRef.current)
    sunVector(simDate, _sun)
    _sunWorld.copy(_sun).applyMatrix4(globe.matrixWorld).sub(globe.position).normalize()

    material.uniforms.uSun.value.copy(_sun)
    material.uniforms.uSunWorld.value.copy(_sunWorld)
    material.uniforms.uMinutes.value = (simTimeMsRef.current - boundsBuiltAt.current) / 60_000
    material.uniforms.uTime.value += delta

    atmosphere.uniforms.uSunWorld.value.copy(_sunWorld)

    // Project 3D Selected Pin Badge cleanly onto 2D screen overlay (React 19 safe, 0 GC)
    const badge = selectedBadgeRef.current
    if (badge) {
      _world.copy(selectedLocalPos).applyMatrix4(globe.matrixWorld)
      _proj.copy(_world).sub(globe.position).normalize()
      _cameraDir.copy(camera.position).sub(globe.position).normalize()
      const facing = _proj.dot(_cameraDir)
      if (facing > 0.24) {
        _world.project(camera)
        const sx = (_world.x * 0.5 + 0.5) * size.width
        const sy = (-_world.y * 0.5 + 0.5) * size.height
        badge.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`
        badge.style.opacity = Math.min(1, (facing - 0.24) * 5).toFixed(2)
      } else {
        badge.style.opacity = '0'
      }
    }

    const hoverBadge = hoverBadgeRef.current
    const hovered = hoveredRef.current
    if (hoverBadge && hovered && hovered.id !== selected.id) {
      const hPos = latLngToVector(hovered.lat, hovered.lng, 1.04)
      _world.copy(hPos).applyMatrix4(globe.matrixWorld)
      _proj.copy(_world).sub(globe.position).normalize()
      _cameraDir.copy(camera.position).sub(globe.position).normalize()
      const facing = _proj.dot(_cameraDir)
      if (facing > 0.18) {
        _world.project(camera)
        const sx = (_world.x * 0.5 + 0.5) * size.width
        const sy = (-_world.y * 0.5 + 0.5) * size.height
        hoverBadge.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -120%)`
        hoverBadge.style.opacity = '1'
      } else {
        hoverBadge.style.opacity = '0'
      }
    } else if (hoverBadge) {
      hoverBadge.style.opacity = '0'
    }
  })

  const subsolar = useMemo(() => subsolarCoordinates(now), [now])

  return (
    <>
      {layers.sky ? <DeepSky /> : null}
      <Starfield />
      <group ref={group} position={[targetGroupX, targetGroupY, 0]}>
        <mesh
          geometry={sphere}
          material={material}
          onClick={(event) => {
            if (motion.current.dragged || !group.current) return
            event.stopPropagation()
            const local = group.current.worldToLocal(event.point.clone())
            const { lat, lng } = vectorToLatLng(local)
            onPick(lat, lng)
          }}
        />
        {layers.clouds && surfaceMode === 'earth' ? <Clouds sunLocal={material.uniforms.uSun.value} /> : null}
        {layers.cityLights && world ? <CityLights world={world} shared={shared} /> : null}
        <mesh geometry={halo} material={atmosphere} raycast={() => null} />
        {layers.sky ? <SunAndMoon simTimeMsRef={simTimeMsRef} globeRef={group} flareRef={flareRef} /> : null}
        {layers.sky ? <MoonOrbit dayBucketMs={Math.floor(now.getTime() / 86_400_000) * 86_400_000} simTimeMsRef={simTimeMsRef} /> : null}

        {/* Sacred Sanctuary Beacon at Makkah (Al-Kaaba) */}
        <KaabaBeacon />

        {/* 3D Great-Circle Qibla Geodesic Arc */}
        {layers.qiblaArc ? (
          <QiblaArc
            lat={selected.lat}
            lng={selected.lng}
            startColor={PERIODS[selectedPeriod].color}
          />
        ) : null}

        {/* Subsolar Zenith Reticle */}
        {layers.subsolar ? <SubsolarMarker lat={subsolar.lat} lng={subsolar.lng} /> : null}

        {/* World Cities */}
        {layers.cities
          ? places.map((place) => {
              const period = place.id === selected.id ? selectedPeriod : (markerPeriod[place.id] ?? 'isha')
              return (
                <CityMarker
                  key={place.id}
                  place={place}
                  period={period}
                  color={PERIODS[period].color}
                  selected={place.id === selected.id}
                  saved={savedIds.has(place.id)}
                  dim={highlight != null && period !== highlight}
                  subtle={surfaceMode === 'earth'}
                  onHover={(info) => {
                    hoveredRef.current = info?.place ?? null
                    onHoverCity(info)
                  }}
                  onSelect={onSelect}
                />
              )
            })
          : null}

        {selected.id.startsWith('pin-') || selected.id === 'here' ? (
          <CityMarker
            place={selected}
            period={selectedPeriod}
            color={PERIODS[selectedPeriod].color}
            selected
            saved={false}
            dim={highlight != null && selectedPeriod !== highlight}
            onHover={() => {}}
            onSelect={onSelect}
          />
        ) : null}
      </group>
    </>
  )
}

function QiblaArc({ lat, lng, startColor }: { lat: number; lng: number; startColor: string }) {
  const arcGeometry = useMemo(() => {
    const pts = greatCircleArc(lat, lng, KAABA.lat, KAABA.lng, 112, 1.008)
    if (pts.length < 2) return null
    const curve = new THREE.CatmullRomCurve3(pts)
    return new THREE.TubeGeometry(curve, 112, 0.0036, 8, false)
  }, [lat, lng])

  const arcMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uStartColor: { value: new THREE.Color('#4c6fff') },
        uEndColor: { value: new THREE.Color('#f5d487') },
        uTime: { value: 0 },
      },
      vertexShader: qiblaArcVertex,
      fragmentShader: qiblaArcFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  }, [])

  useEffect(() => {
    arcMaterial.uniforms.uStartColor.value.set(startColor)
  }, [arcMaterial, startColor])

  useEffect(() => {
    return () => {
      arcGeometry?.dispose()
    }
  }, [arcGeometry])

  useFrame((_, delta) => {
    arcMaterial.uniforms.uTime.value += Math.min(delta, 0.1)
  })

  if (!arcGeometry) return null
  return <mesh geometry={arcGeometry} material={arcMaterial} renderOrder={4} raycast={() => null} />
}

function KaabaBeacon() {
  const position = useMemo(() => latLngToVector(KAABA.lat, KAABA.lng, 1.013), [])
  const orient = useRef<THREE.Group>(null)
  const pulseRef = useRef<THREE.Mesh>(null)

  useLayoutEffect(() => {
    orient.current?.lookAt(0, 0, 0)
  }, [])

  useFrame(({ clock }) => {
    if (!pulseRef.current) return
    const t = (clock.getElapsedTime() * 0.55) % 1
    const s = 1 + t * 1.9
    pulseRef.current.scale.set(s, s, 1)
    const mat = pulseRef.current.material as THREE.MeshBasicMaterial
    mat.opacity = (1 - t) * 0.55
  })

  return (
    <group ref={orient} position={position}>
      <mesh renderOrder={5} rotation={[0, 0, Math.PI / 4]} raycast={() => null}>
        <ringGeometry args={[0.014, 0.021, 4]} />
        <meshBasicMaterial color="#f5d487" side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={pulseRef} renderOrder={4} raycast={() => null}>
        <ringGeometry args={[0.021, 0.025, 36]} />
        <meshBasicMaterial
          color="#f5d487"
          side={THREE.DoubleSide}
          transparent
          opacity={0.5}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

function SubsolarMarker({ lat, lng }: { lat: number; lng: number }) {
  const position = useMemo(() => latLngToVector(lat, lng, 1.011), [lat, lng])
  const orient = useRef<THREE.Group>(null)

  useLayoutEffect(() => {
    orient.current?.lookAt(0, 0, 0)
  }, [position])

  return (
    <group ref={orient} position={position}>
      <mesh renderOrder={3} raycast={() => null}>
        <ringGeometry args={[0.018, 0.023, 32]} />
        <meshBasicMaterial
          color="#ffd27a"
          side={THREE.DoubleSide}
          transparent
          opacity={0.78}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh renderOrder={3} raycast={() => null}>
        <circleGeometry args={[0.0055, 16]} />
        <meshBasicMaterial color="#fff3cf" side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

function CityMarker({
  place,
  period,
  color,
  selected,
  saved,
  dim,
  subtle = false,
  onHover,
  onSelect,
}: {
  place: Place
  period: PeriodId
  color: string
  selected: boolean
  saved: boolean
  dim: boolean
  subtle?: boolean
  onHover: (info: HoveredCityInfo) => void
  onSelect: (place: Place) => void
}) {
  const position = useMemo(() => latLngToVector(place.lat, place.lng, 1.012), [place.lat, place.lng])
  const orient = useRef<THREE.Group>(null)

  useLayoutEffect(() => {
    orient.current?.lookAt(0, 0, 0)
  }, [position])

  const radius = (selected ? 0.0155 : saved ? 0.0125 : 0.0095) * (subtle && !selected ? 0.5 : 1)

  return (
    <group ref={orient} position={position}>
      <mesh renderOrder={3} raycast={() => null}>
        <sphereGeometry args={[radius, 16, 16]} />
        <meshBasicMaterial color={color} transparent opacity={dim ? 0.2 : 1} toneMapped={false} />
      </mesh>
      {saved && !selected ? (
        <mesh renderOrder={3} raycast={() => null}>
          <ringGeometry args={[0.016, 0.02, 24]} />
          <meshBasicMaterial
            color="#e6c98a"
            side={THREE.DoubleSide}
            transparent
            opacity={dim ? 0.2 : 0.72}
            toneMapped={false}
          />
        </mesh>
      ) : null}
      <mesh
        onPointerOver={(event) => {
          event.stopPropagation()
          onHover({ place, period })
        }}
        onPointerOut={() => {
          onHover(null)
        }}
        onClick={(event) => {
          event.stopPropagation()
          onSelect(place)
        }}
      >
        <sphereGeometry args={[0.038, 10, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {selected ? (
        <mesh raycast={() => null} renderOrder={4}>
          <ringGeometry args={[0.023, 0.032, 48]} />
          <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.95} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  )
}

let _starGeometry: THREE.BufferGeometry | null = null

function getStarfieldGeometry() {
  if (_starGeometry) return _starGeometry
  const count = 9000
  const positions = new Float32Array(count * 3)
  const starColors = new Float32Array(count * 3)
  const cWarm = new THREE.Color('#f7ebd4')
  const cCool = new THREE.Color('#c8d8ff')
  const cGold = new THREE.Color('#ebd099')
  const tmp = new THREE.Color()

  let seed = 0x6d2b79f5
  const nextRand = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  for (let i = 0; i < count; i++) {
    const radius = 56 + nextRand() * 12
    const theta = nextRand() * Math.PI * 2
    const phi = Math.acos(2 * nextRand() - 1)
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = radius * Math.cos(phi)
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta)

    const pick = nextRand()
    tmp.copy(pick < 0.62 ? cWarm : pick < 0.86 ? cCool : cGold)
    const brightness = 0.45 + nextRand() * 0.55
    starColors[i * 3] = tmp.r * brightness
    starColors[i * 3 + 1] = tmp.g * brightness
    starColors[i * 3 + 2] = tmp.b * brightness
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(starColors, 3))
  _starGeometry = geo
  return geo
}

function Starfield() {
  const geometry = useMemo(() => getStarfieldGeometry(), [])
  const ref = useRef<THREE.Points>(null)
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y -= Math.min(delta, 0.1) * 0.006
  })

  return (
    <points ref={ref} geometry={geometry}>
      <pointsMaterial
        vertexColors
        size={1.6}
        sizeAttenuation={false}
        depthWrite={false}
        transparent
        opacity={0.86}
      />
    </points>
  )
}
