import { memo, useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { CATALOGUE } from '../data/catalogue'
import { LIVING } from '../data/flat'
import { corners, findIssues, overlaps } from '../lib/layout'
import { useStore, type Item } from '../store'
import { HitBox, Model } from './Furniture'
import { Room } from './Room'

const { w: W, d: D } = LIVING
const RAD = Math.PI / 180
const EYE = 1.55
const sunTarget = new THREE.Object3D()

const FurnitureItem = memo(function FurnitureItem({ item, selected, problem }: { item: Item; selected: boolean; problem: boolean }) {
  const { select, startDrag } = useStore.getState()
  const get = useThree((s) => s.get)
  const [w, d] = CATALOGUE[item.type].size, m = 0.05

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    if (useStore.getState().view === 'walk') return
    const controls = get().controls as { enabled: boolean } | null
    if (controls) controls.enabled = false
    grab.set(item.x - e.point.x, item.z - e.point.z)
    grabHeight = e.point.y
    startDrag(item.id)
  }
  const click = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta < 5) select(item.id) }

  return (
    <group position={[item.x, 0, item.z]} rotation-y={item.rot * RAD} onPointerDown={down} onClick={click}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'grab' }} onPointerOut={() => (document.body.style.cursor = '')}>
      <Model type={item.type} level={item.level} color={item.color} />
      <HitBox type={item.type} />
      {(selected || problem) && (
        <lineSegments position-y={0.03} renderOrder={5}>
          <edgesGeometry args={[new THREE.PlaneGeometry(w + m, d + m).rotateX(-Math.PI / 2)]} key={item.type} />
          <lineBasicMaterial color={problem ? '#d2311f' : '#0b7a6c'} depthTest={false} transparent toneMapped={false} />
        </lineSegments>
      )}
      {(selected || problem) && (
        <mesh position-y={0.022} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w + 0.16, d + 0.16]} />
          <meshBasicMaterial color={problem ? '#d2311f' : '#12a08d'} transparent opacity={0.42} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
})

const grab = new THREE.Vector2()
let grabHeight = 0

/** Moves the held item with the pointer, at the height where it was grabbed. */
function DragHandler() {
  const { gl, camera, invalidate, get } = useThree()
  const dragging = useStore((s) => s.dragging)
  useEffect(() => {
    if (!dragging) return
    const ray = new THREE.Raycaster(), hit = new THREE.Vector3()
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -grabHeight)
    const move = (e: PointerEvent) => {
      const b = gl.domElement.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera)
      if (ray.ray.intersectPlane(plane, hit)) useStore.getState().dragTo(hit.x + grab.x, hit.z + grab.y)
      invalidate()
    }
    const up = () => {
      useStore.getState().endDrag()
      const controls = get().controls as { enabled: boolean } | null
      if (controls) controls.enabled = true
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [dragging, gl, camera, invalidate, get])
  return null
}

function Overview() {
  const { camera, size, invalidate } = useThree()
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = 32
    // step back on narrow screens so the whole room fits
    const back = Math.max(1, 1.15 / (size.width / size.height))
    cam.position.set(W / 2 - 2.6 * back, 0.6 + 6.6 * back, D / 2 + 6.4 * back)
    cam.updateProjectionMatrix()
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the view opens
  }, [camera])
  return <OrbitControls makeDefault target={[W / 2, 0.6, D / 2]} minDistance={3} maxDistance={18} maxPolarAngle={1.45} enablePan={false} />
}

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
}
function Walk() {
  const { camera, gl, invalidate } = useThree()
  const keys = useRef(new Set<string>())
  const look = useRef({ yaw: 0.62, pitch: -0.12 })
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera, el = gl.domElement, held = keys.current
    cam.fov = 66
    cam.position.set(W - 0.6, EYE, D - 0.5)
    cam.updateProjectionMatrix()
    let last: [number, number] | null = null
    const down = (e: PointerEvent) => { last = [e.clientX, e.clientY] }
    const move = (e: PointerEvent) => {
      if (!last) return
      look.current.yaw += (e.clientX - last[0]) * 0.0045
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + (e.clientY - last[1]) * 0.0045, -1.2, 1.2)
      last = [e.clientX, e.clientY]
      invalidate()
    }
    const up = () => { last = null }
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement).matches?.('input, select, textarea')
    const key = (e: KeyboardEvent) => {
      if (!KEYS[e.code] || typing(e) || e.ctrlKey || e.metaKey) return
      e.preventDefault(); held.add(e.code); invalidate()
    }
    const release = (e: KeyboardEvent) => held.delete(e.code)
    const clear = () => held.clear()
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', key); window.addEventListener('keyup', release); window.addEventListener('blur', clear)
    invalidate()
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', key); window.removeEventListener('keyup', release); window.removeEventListener('blur', clear)
      held.clear()
    }
  }, [camera, gl, invalidate])

  useFrame((_, delta) => {
    let x = 0, y = 0
    for (const k of keys.current) { x += KEYS[k][0]; y += KEYS[k][1] }
    const { yaw, pitch } = look.current
    if (x || y) {
      const v = (1.7 * Math.min(delta, 0.05)) / Math.hypot(x, y), p = camera.position
      const dx = (Math.cos(yaw) * x - Math.sin(yaw) * y) * v, dz = (-Math.sin(yaw) * x - Math.cos(yaw) * y) * v
      // try each direction on its own, so you slide along furniture
      if (canStand(p.x + dx, p.z, p.x, p.z)) p.x += dx
      if (canStand(p.x, p.z + dz, p.x, p.z)) p.z += dz
      invalidate()
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
  })
  return null
}

const body = (x: number, z: number, r = 0.18): [number, number][] => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]
function canStand(x: number, z: number, fromX: number, fromZ: number) {
  if (x < 0.3 || z < 0.3 || x > W - 0.3 || z > D - 0.3) return false
  // furniture dropped on top of the viewer must not trap them
  return useStore.getState().design.items.every((i) => {
    if (CATALOGUE[i.type].flat) return true
    const c = corners(i)
    return !overlaps(body(x, z), c) || overlaps(body(fromX, fromZ), c)
  })
}

/** Redraw when the design changes; the canvas otherwise rests. */
function Redraw() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => useStore.subscribe(() => invalidate()), [invalidate])
  return null
}

export function Scene() {
  const { items, wall, floor } = useStore((s) => s.design)
  const selected = useStore((s) => s.selected), view = useStore((s) => s.view)
  const issues = findIssues(LIVING, items), walking = view === 'walk'
  return (
    <Canvas shadows="percentage" frameloop="demand" dpr={[1, 1.2]} gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ near: 0.05, far: 60 }} onPointerMissed={() => useStore.getState().select(null)}>
      <color attach="background" args={['#e4d8c6']} />
      <hemisphereLight args={['#fff6e8', '#b08a63', 0.75]} />
      <primitive object={sunTarget} position={[1.9, 0, 1.9]} />
      <directionalLight position={[-1.6, 4.6, -5.2]} target={sunTarget} color="#ffe2b8" intensity={5} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={5}
        shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-camera-far={16} />
      <pointLight position={[W / 2, 2.5, D / 2]} color="#ffdcae" intensity={walking ? 7 : 6} decay={1.7} />
      <Environment resolution={64} frames={1} environmentIntensity={0.55}>
        <color attach="background" args={['#8d7f6e']} />
        <Lightformer position={[0, 1, -5]} scale={[5, 3, 1]} intensity={4} color="#eaf3ff" />
        <Lightformer position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} intensity={1.1} color="#fff1dc" />
      </Environment>

      <Room wall={wall} floor={floor} walking={walking} />
      {items.map((i) => <FurnitureItem key={i.id} item={i} selected={selected === i.id} problem={!!issues[i.id]} />)}

      <DragHandler />
      <Redraw />
      {walking ? <Walk /> : <Overview />}
      <EffectComposer multisampling={0}>
        <N8AO halfRes aoRadius={0.45} intensity={2.2} distanceFalloff={0.6} color="#2b1a0d" />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  )
}
