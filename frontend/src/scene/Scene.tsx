import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { FLAT_SIZE, HEIGHT, roomById, ROOMS } from '../data/flat'
import { roomAt } from '../lib/walking'
import { useStore } from '../store'
import { DragHandler } from './FurnitureItem'
import { OverviewCamera } from './OverviewCamera'
import { Room } from './Room'
import { WalkCamera } from './WalkCamera'

const CENTRE: [number, number, number] = [FLAT_SIZE.w / 2, 0, FLAT_SIZE.d / 2]
const sunTarget = new THREE.Object3D()

/** Redraw when something changes; the canvas otherwise rests. Shadows are only worked out again then. */
function Redraw() {
  const { gl, invalidate } = useThree()
  useEffect(() => {
    const redraw = () => { gl.shadowMap.needsUpdate = true; invalidate() }
    gl.shadowMap.autoUpdate = false
    redraw()
    return useStore.subscribe((now, before) => {
      if (now.design !== before.design || now.view !== before.view || now.room !== before.room) redraw()
      else invalidate()
    })
  }, [gl, invalidate])
  return null
}

/** A ceiling light that goes with you from room to room. */
function CeilingLight() {
  const light = useRef<THREE.PointLight>(null)
  useFrame(({ camera, invalidate }) => {
    const { view, room } = useStore.getState()
    const at = (view === 'walk' && roomAt(camera.position.x, camera.position.z)) || roomById(room)
    const p = light.current!.position, x = at.x + at.w / 2, z = at.z + at.d / 2
    if (Math.hypot(p.x - x, p.z - z) < 0.01) return
    if (view === 'walk' && p.y) { p.x += (x - p.x) * 0.15; p.z += (z - p.z) * 0.15; invalidate() } else p.set(x, HEIGHT - 0.3, z)
  })
  return <pointLight ref={light} position={[0, 0, 0]} color="#ffdcae" intensity={7} decay={1.7} />
}

export function Scene() {
  const view = useStore((s) => s.view), picked = useStore((s) => s.room)
  const room = roomById(picked)
  return (
    <Canvas shadows="percentage" frameloop="demand" dpr={[1, 1.2]} gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ near: 0.05, far: 80 }} onPointerMissed={() => useStore.getState().select(null)}>
      <color attach="background" args={['#e4d8c6']} />
      <hemisphereLight args={['#fff6e8', '#b08a63', view === 'flat' ? 1.1 : 0.75]} />
      <primitive object={sunTarget} position={CENTRE} />
      <directionalLight position={[CENTRE[0] - 4.6, 6, CENTRE[2] - 9.2]} target={sunTarget} color="#ffe2b8" intensity={view === 'flat' ? 2.6 : 5} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={5}
        shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-7} shadow-camera-far={26} />
      <CeilingLight />
      <Environment resolution={64} frames={1} environmentIntensity={0.55}>
        <color attach="background" args={['#8d7f6e']} />
        <Lightformer position={[0, 1, -5]} scale={[5, 3, 1]} intensity={4} color="#eaf3ff" />
        <Lightformer position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} intensity={1.1} color="#fff1dc" />
      </Environment>

      {(view === 'room' ? [room] : ROOMS).map((r) => <Room key={r.id} plan={r} view={view} />)}

      <DragHandler />
      <Redraw />
      {view === 'walk' ? <WalkCamera /> : <OverviewCamera key={view} room={view === 'room' ? room : undefined} />}
      <EffectComposer multisampling={0}>
        <N8AO halfRes aoRadius={0.45} intensity={2.2} distanceFalloff={0.6} color="#2b1a0d" />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  )
}
