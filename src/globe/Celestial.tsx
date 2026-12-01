import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { gmstDeg, latLngToVector, moonPosition, moonVector, sunVector } from '../lib/geo'
import type { WorldCities } from '../lib/worldCities'
import {
  cityLightsFragment,
  cityLightsVertex,
  cloudsFragment,
  cloudsVertex,
  moonFragment,
  moonVertex,
  skyFragment,
  skyVertex,
  sunFragment,
  sunVertex,
} from './celestialShaders'

type Uniform<T> = { value: T }

/** Uniform objects shared with the globe material, so the lights read the same prayer field. */
export type SharedPrayerUniforms = {
  uBounds: Uniform<THREE.Texture>
  uBoundRows: Uniform<number>
  uHasBounds: Uniform<number>
  uMinutes: Uniform<number>
  uColors: Uniform<THREE.Color[]>
  uSun: Uniform<THREE.Vector3>
  uHighlight: Uniform<number>
  uTime: Uniform<number>
}

const SUN_DISTANCE = 30
const MOON_DISTANCE = 7.5
const MOON_RADIUS = 0.27

// ---------------------------------------------------------------------------------------------

export function DeepSky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  )
  const ref = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    material.uniforms.uTime.value += Math.min(delta, 0.1)
    if (ref.current) ref.current.rotation.y -= Math.min(delta, 0.1) * 0.004
  })
  return (
    <mesh ref={ref} material={material} renderOrder={-10} raycast={() => null}>
      <sphereGeometry args={[78, 64, 32]} />
    </mesh>
  )
}

// ---------------------------------------------------------------------------------------------

export function CityLights({ world, shared }: { world: WorldCities; shared: SharedPrayerUniforms }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)

  const geometry = useMemo(() => {
    const n = world.count
    const positions = new Float32Array(n * 3)
    const latLng = new Float32Array(n * 2)
    const pop = new Float32Array(n)
    const v = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      v.copy(latLngToVector(world.lat[i], world.lng[i], 1.0025))
      positions.set([v.x, v.y, v.z], i * 3)
      latLng[i * 2] = world.lat[i]
      latLng[i * 2 + 1] = world.lng[i]
      pop[i] = world.pop[i]
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('aLatLng', new THREE.BufferAttribute(latLng, 2))
    g.setAttribute('aPop', new THREE.BufferAttribute(pop, 1))
    g.computeBoundingSphere()
    return g
  }, [world])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          uPixelRatio: { value: 1 },
          uZoom: { value: 4.35 },
        },
        vertexShader: cityLightsVertex,
        fragmentShader: cityLightsFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [shared],
  )

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  useFrame(() => {
    material.uniforms.uPixelRatio.value = gl.getPixelRatio()
    material.uniforms.uZoom.value = camera.position.length()
  })

  return <points geometry={geometry} material={material} renderOrder={6} raycast={() => null} />
}

// ---------------------------------------------------------------------------------------------

export function Clouds({ sunLocal, opacity = 0.62 }: { sunLocal: THREE.Vector3; opacity?: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSun: { value: sunLocal }, uTime: { value: 0 }, uOpacity: { value: opacity } },
        vertexShader: cloudsVertex,
        fragmentShader: cloudsFragment,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [opacity, sunLocal],
  )
  useEffect(() => () => material.dispose(), [material])
  useFrame((_, delta) => {
    material.uniforms.uTime.value += Math.min(delta, 0.1) * 60
  })
  return (
    <mesh material={material} renderOrder={2} raycast={() => null}>
      <sphereGeometry args={[1.011, 192, 96]} />
    </mesh>
  )
}

// ---------------------------------------------------------------------------------------------

/**
 * Sun and Moon placed in the Earth-fixed frame at their true directions for the simulated
 * instant, so dragging the globe swings them through the sky exactly as Google Earth does.
 */
export function SunAndMoon({
  simTimeMsRef,
  globeRef,
  flareRef,
  showMoon = true,
}: {
  simTimeMsRef: RefObject<number>
  globeRef: RefObject<THREE.Group | null>
  flareRef?: RefObject<HTMLDivElement | null>
  showMoon?: boolean
}) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const sunRef = useRef<THREE.Mesh>(null)
  const moonRef = useRef<THREE.Mesh>(null)

  const sunMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: sunVertex,
        fragmentShader: sunFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  )
  const moonMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSunWorld: { value: new THREE.Vector3(1, 0, 0) }, uEarthWorld: { value: new THREE.Vector3() } },
        vertexShader: moonVertex,
        fragmentShader: moonFragment,
        toneMapped: false,
      }),
    [],
  )

  const tmp = useMemo(
    () => ({
      sun: new THREE.Vector3(),
      moon: new THREE.Vector3(),
      sunWorld: new THREE.Vector3(),
      moonWorld: new THREE.Vector3(),
      center: new THREE.Vector3(),
      ray: new THREE.Vector3(),
      proj: new THREE.Vector3(),
    }),
    [],
  )

  useFrame((_, delta) => {
    const globe = globeRef.current
    if (!globe) return
    const date = new Date(simTimeMsRef.current ?? Date.now())
    sunMaterial.uniforms.uTime.value += Math.min(delta, 0.1)

    sunVector(date, tmp.sun).normalize()
    sunRef.current?.position.copy(tmp.sun).multiplyScalar(SUN_DISTANCE)

    if (moonRef.current) {
      moonVector(date, tmp.moon).normalize()
      moonRef.current.position.copy(tmp.moon).multiplyScalar(MOON_DISTANCE)
      // Sun direction in world space (the sun is effectively at infinity)
      tmp.sunWorld.copy(tmp.sun).transformDirection(globe.matrixWorld)
      moonMaterial.uniforms.uSunWorld.value.copy(tmp.sunWorld)
      moonRef.current.getWorldPosition(tmp.moonWorld)
      globe.getWorldPosition(tmp.center)
      moonMaterial.uniforms.uEarthWorld.value.copy(tmp.center).sub(tmp.moonWorld).normalize()
    }

    // Screen-space lens flare, hidden when the Earth eclipses the sun
    const flare = flareRef?.current
    if (flare && sunRef.current) {
      sunRef.current.getWorldPosition(tmp.sunWorld)
      globe.getWorldPosition(tmp.center)
      tmp.ray.copy(tmp.sunWorld).sub(camera.position).normalize()
      const toCenter = tmp.center.clone().sub(camera.position)
      const along = toCenter.dot(tmp.ray)
      const miss = Math.sqrt(Math.max(0, toCenter.lengthSq() - along * along))
      const occlusion = along > 0 ? THREE.MathUtils.smoothstep(miss, 1.0, 1.12) : 1
      tmp.proj.copy(tmp.sunWorld).project(camera)
      const onScreen = tmp.proj.z < 1 && Math.abs(tmp.proj.x) < 1.3 && Math.abs(tmp.proj.y) < 1.3
      const vis = onScreen ? occlusion * (1 - THREE.MathUtils.smoothstep(Math.hypot(tmp.proj.x, tmp.proj.y), 0.9, 1.3)) : 0
      flare.style.opacity = vis.toFixed(3)
      if (vis > 0.001) {
        const sx = (tmp.proj.x * 0.5 + 0.5) * size.width
        const sy = (-tmp.proj.y * 0.5 + 0.5) * size.height
        const cx = size.width / 2
        const cy = size.height / 2
        const kids = flare.children
        for (let i = 0; i < kids.length; i++) {
          const el = kids[i] as HTMLElement
          const t = Number(el.dataset.t ?? 0)
          const x = sx + (cx - sx) * t
          const y = sy + (cy - sy) * t
          el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
        }
      }
    }
  })

  return (
    <>
      <mesh ref={sunRef} material={sunMaterial} scale={[9, 9, 1]} renderOrder={-5} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      {showMoon ? (
        <mesh ref={moonRef} material={moonMaterial} raycast={() => null}>
          <sphereGeometry args={[MOON_RADIUS, 64, 32]} />
        </mesh>
      ) : null}
    </>
  )
}

/**
 * The Moon's true path for the coming sidereal month, drawn as a faint ring in the
 * Earth-fixed frame. Because Earth turns under it, the path is shown in the frame where
 * the Moon itself is placed (sublunar direction per sample, de-rotated by sidereal time).
 */
export function MoonOrbit({ dayBucketMs, simTimeMsRef }: { dayBucketMs: number; simTimeMsRef: RefObject<number> }) {
  const geometry = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const start = new Date(dayBucketMs)
    const steps = 160
    const span = 27.32 * 86_400_000
    // Sample at fixed sidereal angle so the ring is the orbit, not a spiral of Earth's spin
    const startGmst = gmstDeg(start)
    for (let i = 0; i <= steps; i++) {
      const date = new Date(start.getTime() + (i / steps) * span)
      const m = moonPosition(date)
      const lng = m.lng + (gmstDeg(date) - startGmst)
      pts.push(latLngToVector(m.lat, lng, MOON_DISTANCE))
    }
    return new THREE.BufferGeometry().setFromPoints(pts)
  }, [dayBucketMs])
  useEffect(() => () => geometry.dispose(), [geometry])
  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({ color: '#9fb2ff', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }),
    [],
  )
  const ref = useRef<THREE.LineLoop>(null)
  useFrame(() => {
    if (!ref.current) return
    // Earth turns under the orbit: shift the ring west by the sidereal angle elapsed since sampling
    const elapsed = gmstDeg(new Date(simTimeMsRef.current ?? dayBucketMs)) - gmstDeg(new Date(dayBucketMs))
    ref.current.rotation.y = (-elapsed * Math.PI) / 180
  })
  return <lineLoop ref={ref} geometry={geometry} material={material} raycast={() => null} />
}
