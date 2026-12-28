import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { FloorId } from '../data/catalogue'
import { HEIGHT as H, LIVING, WALL as T, wallLength, type Opening, type Side } from '../data/flat'
import { Box } from './Furniture'
import { boxGeometry, floorMaterial, outsideMaterial } from './materials'

const { w: W, d: D } = LIVING
const SIDES: Side[] = ['N', 'W', 'E', 'S']
const MAIN_DOOR = LIVING.openings.find((o) => o.type === 'door' && !o.leadsTo)!
const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

// Each wall is built along x with its room face at z = 0 and its thickness
// towards -z, then turned into place.
const PLACE: Record<Side, { position: [number, number, number]; rotation: number; normal: [number, number] }> = {
  N: { position: [0, 0, 0], rotation: 0, normal: [0, -1] },
  S: { position: [0, 0, D], rotation: Math.PI, normal: [0, 1] },
  W: { position: [0, 0, 0], rotation: Math.PI / 2, normal: [-1, 0] },
  E: { position: [W, 0, 0], rotation: -Math.PI / 2, normal: [1, 0] },
}
// Plan position along the wall -> local x after the turn.
const along = (side: Side, v: number) => (side === 'N' || side === 'E' ? v : -v)

/** The solid parts of a wall around its openings, as [from, to, bottom, top]. */
function pieces(side: Side, length: number, openings: Opening[]) {
  const a = side === 'N' ? -T : 0, b = side === 'N' ? length + T : length
  const out: [number, number, number, number][] = []
  let c = a
  for (const o of openings) {
    out.push([c, o.from, 0, H])
    if (o.sill > 0) out.push([o.from, o.to, 0, o.sill])
    out.push([o.from, o.to, o.head, H])
    c = o.to
  }
  out.push([c, b, 0, H])
  return out.filter(([from, to, bottom, top]) => to > from && top > bottom)
}

function WallMesh({ side, color, walking }: { side: Side; color: string; walking: boolean }) {
  const visible = useRef<THREE.Group>(null)
  const { position, rotation, normal } = PLACE[side]
  const openings = LIVING.openings.filter((o) => o.side === side)
  const parts = pieces(side, wallLength(LIVING, side), openings)
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.92 }), [color])

  // Hide the walls between the camera and the room. Their shadows stay.
  useFrame(({ camera }) => {
    if (!visible.current) return
    const outside = (camera.position.x - position[0]) * normal[0] + (camera.position.z - position[2]) * normal[1]
    visible.current.visible = outside < 0.02
  })

  const mesh = ([a, b, y0, y1]: number[], i: number, m: THREE.Material, shadow: boolean) => (
    <mesh key={i} geometry={boxGeometry(b - a, y1 - y0, T)} material={m} castShadow={shadow} receiveShadow={!shadow}
      position={[along(side, (a + b) / 2), (y0 + y1) / 2, -T / 2]} />
  )
  return (
    <group position={position} rotation-y={rotation}>
      {parts.map((p, i) => mesh(p, i, shadowOnly, true))}
      <group ref={visible}>
        {parts.map((p, i) => mesh(p, i, paint, false))}
        {parts.filter((p) => p[2] === 0).map(([a, b], i) => (
          <Box key={i} size={[b - a, 0.08, 0.014]} at={[along(side, (a + b) / 2), 0, 0.007]} color="#f7f3ea" castShadow={false} />
        ))}
        {openings.filter((o) => o.type !== 'gap').map((o, i) => (
          <group key={i} position={[along(side, (o.from + o.to) / 2), 0, -T / 2]}>
            {o.type === 'window' ? <Window o={o} walking={walking} /> : <Door o={o} />}
          </group>
        ))}
      </group>
    </group>
  )
}

function Window({ o, walking }: { o: Opening; walking: boolean }) {
  const w = o.to - o.from, h = o.head - o.sill, c = '#f7f5f0'
  return (
    <group position-y={o.sill}>
      {[-1, 1].map((s) => <Box key={s} size={[0.05, h, 0.07]} at={[s * (w / 2 - 0.025), 0, 0]} color={c} />)}
      <Box size={[w, 0.05, 0.07]} color={c} /><Box size={[w, 0.05, 0.07]} at={[0, h - 0.05, 0]} color={c} />
      {[-1, 1].map((s) => <Box key={s} size={[0.045, h, 0.05]} at={[(s * w) / 6, 0, 0]} color={c} />)}
      <Box size={[w + 0.1, 0.03, 0.2]} at={[0, -0.03, 0.06]} kind="gloss" color="#5a5450" />
      <mesh visible={walking} position={[0, h / 2 + 0.3, -3.2]} material={outsideMaterial('')}><planeGeometry args={[9, 6.4]} /></mesh>
    </group>
  )
}

function Door({ o }: { o: Opening }) {
  const w = o.to - o.from, wood = '#80553a'
  return (
    <group>
      {[-1, 1].map((s) => <Box key={s} size={[0.07, o.head + 0.07, T + 0.03]} at={[s * (w / 2 + 0.01), 0, 0]} kind="wood" color="#5d3d29" />)}
      <Box size={[w + 0.02, 0.07, T + 0.03]} at={[0, o.head, 0]} kind="wood" color="#5d3d29" />
      <Box size={[w - 0.05, o.head - 0.01, 0.04]} at={[0, 0, 0.03]} kind="wood" color={wood} r={0.004} />
      {[0.18, 1.08].map((y, i) => <Box key={y} size={[w - 0.36, i ? 0.84 : 0.74, 0.012]} at={[0, y, 0.052]} kind="wood" color="#8d6145" r={0.005} />)}
      <Box size={[0.14, 0.02, 0.02]} at={[-w / 2 + 0.17, 1, 0.09]} kind="metal" color="#b8935a" r={0.008} />
      <Box size={[0.04, 0.18, 0.01]} at={[-w / 2 + 0.11, 0.92, 0.055]} kind="metal" color="#b8935a" />
    </group>
  )
}

/** Quarter circle showing where the main door opens. */
function DoorSwing() {
  const width = MAIN_DOOR.to - MAIN_DOOR.from
  return (
    <mesh position={[W, 0.006, MAIN_DOOR.to]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[width - 0.015, width, 40, 1, Math.PI / 2, Math.PI / 2]} />
      <meshBasicMaterial color="#6b5a4a" transparent opacity={0.55} />
    </mesh>
  )
}

export function Room({ wall, floor, walking }: { wall: string; floor: FloorId; walking: boolean }) {
  return (
    <>
      <mesh geometry={boxGeometry(W + T * 2, 0.1, D + T * 2)} material={floorMaterial(floor)} position={[W / 2, -0.05, D / 2]} receiveShadow />
      {SIDES.map((side) => <WallMesh key={side} side={side} color={wall} walking={walking} />)}
      {/* The rest of the flat, seen through the open corner while walking. */}
      <group visible={walking}>
        <mesh geometry={boxGeometry(8, 0.1, 6)} material={floorMaterial(floor)} position={[0, -0.055, D + 2]} receiveShadow />
        <mesh geometry={boxGeometry(9, H, 0.1)} position={[0, H / 2, D + 3.1]} receiveShadow><meshStandardMaterial color="#dcc3a6" roughness={0.95} /></mesh>
        <mesh geometry={boxGeometry(0.1, H, 8)} position={[-1.6, H / 2, D]} receiveShadow><meshStandardMaterial color="#ece4d6" roughness={0.95} /></mesh>
        <mesh geometry={boxGeometry(9, 0.1, 9)} position={[0, H + 0.05, D]}><meshStandardMaterial color="#faf7f1" roughness={1} /></mesh>
      </group>
      <mesh geometry={boxGeometry(W + 0.3, 0.08, D + 0.3)} material={shadowOnly} position={[W / 2, H + 0.06, D / 2]} castShadow />
      {!walking && <DoorSwing />}
    </>
  )
}
