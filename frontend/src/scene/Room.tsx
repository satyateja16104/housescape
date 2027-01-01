import { useMemo, useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { HEIGHT, isFurnished, WALL, wallLength, type Opening, type RoomKind, type RoomPlan, type Side } from '../data/flat'
import { findIssues } from '../lib/layout'
import { currentRoom, useRoomItems, useStore, type Finish, type View } from '../store'
import { FurnitureItem } from './FurnitureItem'
import { boxGeometry, floorMaterial, outsideMaterial } from './materials'
import { Box } from './ModelParts'

const SIDES: Side[] = ['N', 'W', 'E', 'S']
const CUT = 1.1 // wall height when looking down at the whole flat
const TILED: Finish = { wall: '#dfe5e3', floor: 'marble' }, PLAIN: Finish = { wall: '#f2ebdf', floor: 'oak' }
/** The look of rooms that get no furniture. */
const bareFinish = (kind: RoomKind) => (kind === 'passage' ? PLAIN : TILED)
const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

// Each wall is built along x with its room face at z = 0 and its thickness
// towards -z, then turned into place.
const place = (side: Side, { w, d }: RoomPlan): { position: [number, number, number]; rotation: number; normal: [number, number] } => ({
  N: { position: [0, 0, 0] as [number, number, number], rotation: 0, normal: [0, -1] as [number, number] },
  S: { position: [0, 0, d] as [number, number, number], rotation: Math.PI, normal: [0, 1] as [number, number] },
  W: { position: [0, 0, 0] as [number, number, number], rotation: Math.PI / 2, normal: [-1, 0] as [number, number] },
  E: { position: [w, 0, 0] as [number, number, number], rotation: -Math.PI / 2, normal: [1, 0] as [number, number] },
})[side]
// Plan position along the wall -> local x after the turn.
const along = (side: Side, v: number) => (side === 'N' || side === 'E' ? v : -v)

/** The solid parts of a wall around its openings, as [from, to, bottom, top]. */
function pieces(side: Side, length: number, openings: Opening[], thick: number, height: number) {
  const corner = side === 'N' || side === 'S' ? thick : 0
  const out: [number, number, number, number][] = []
  let c = -corner
  for (const o of [...openings].sort((a, b) => a.from - b.from)) {
    out.push([c, o.from, 0, height], [o.from, o.to, 0, o.sill], [o.from, o.to, o.head, height])
    c = o.to
  }
  out.push([c, length + corner, 0, height])
  return out.filter(([from, to, bottom, top]) => to > from && top > bottom)
}

function Wall({ plan, side, color, view }: { plan: RoomPlan; side: Side; color: string; view: View }) {
  const visible = useRef<THREE.Group>(null)
  const { position, rotation, normal } = place(side, plan)
  // Two rooms share a wall and draw half of it each. A room shown alone has the whole wall.
  const thick = view === 'room' ? WALL : WALL / 2
  const length = wallLength(plan, side), openings = plan.openings.filter((o) => o.side === side)
  const parts = pieces(side, length, openings, thick, view === 'flat' ? CUT : HEIGHT)
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.92 }), [color])

  // Hide the walls between the camera and the room. Their shadows stay.
  useFrame(({ camera }) => {
    if (!visible.current) return
    const outside = (camera.position.x - plan.x - position[0]) * normal[0] + (camera.position.z - plan.z - position[2]) * normal[1]
    visible.current.visible = view !== 'room' || outside < 0.02
  })

  const mesh = ([a, b, y0, y1]: number[], i: number, m: THREE.Material, shadow: boolean) => (
    <mesh key={i} geometry={boxGeometry(b - a, y1 - y0, thick)} material={m} castShadow={shadow} receiveShadow={!shadow}
      position={[along(side, (a + b) / 2), (y0 + y1) / 2, -thick / 2]} />
  )
  return (
    <group position={position} rotation-y={rotation}>
      {parts.map((p, i) => mesh(p, i, shadowOnly, true))}
      <group ref={visible}>
        {parts.map((p, i) => mesh(p, i, paint, false))}
        {parts.filter((p) => p[2] === 0).map(([a, b], i) => (
          <Box key={i} size={[b - a, 0.08, 0.014]} at={[along(side, (a + b) / 2), 0, 0.007]} color="#f7f3ea" castShadow={false} />
        ))}
        {view !== 'flat' && openings.map((o) => (
          <group key={o.from} position={[along(side, (o.from + o.to) / 2), 0, -WALL / 2]}>
            {o.type === 'window' && <Window o={o} walking={view === 'walk'} />}
            {o.type === 'door' && <DoorIn plan={plan} o={o} length={length} walking={view === 'walk'} />}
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

/** Doors between rooms stand open while you walk. Both rooms list such a door, so only the later one draws it. */
function DoorIn({ plan, o, length, walking }: { plan: RoomPlan; o: Opening; length: number; walking: boolean }) {
  const rooms = useStore((s) => s.design.rooms)
  if (!walking || !o.leadsTo) return <Door o={o} />
  if (rooms.findIndex((r) => r.id === o.leadsTo) > rooms.indexOf(plan)) return null
  const hingeAtEnd = length - o.to < o.from // at the nearer corner, so the open door is out of the way
  return <Door o={o} openAt={along(o.side, hingeAtEnd ? 1 : -1)} />
}

/** `openAt` is the side of the hinge, -1 or 1, for a door that stands open. */
function Door({ o, openAt = 0 }: { o: Opening; openAt?: number }) {
  const w = o.to - o.from, wood = '#80553a'
  return (
    <group>
      {[-1, 1].map((s) => <Box key={s} size={[0.07, o.head + 0.07, WALL + 0.03]} at={[s * (w / 2 + 0.01), 0, 0]} kind="wood" color="#5d3d29" />)}
      <Box size={[w + 0.02, 0.07, WALL + 0.03]} at={[0, o.head, 0]} kind="wood" color="#5d3d29" />
      <group position={[(openAt * w) / 2, 0, openAt ? WALL / 2 : 0]} rotation-y={openAt * 1.5}>
        <group position-x={(-openAt * w) / 2}>
          <Box size={[w - 0.05, o.head - 0.01, 0.04]} at={[0, 0, 0.03]} kind="wood" color={wood} r={0.004} />
          {[0.18, 1.08].map((y, i) => <Box key={y} size={[w - 0.36, i ? 0.84 : 0.74, 0.012]} at={[0, y, 0.052]} kind="wood" color="#8d6145" r={0.005} />)}
          <Box size={[0.14, 0.02, 0.02]} at={[-w / 2 + 0.17, 1, 0.09]} kind="metal" color="#b8935a" r={0.008} />
          <Box size={[0.04, 0.18, 0.01]} at={[-w / 2 + 0.11, 0.92, 0.055]} kind="metal" color="#b8935a" />
        </group>
      </group>
    </group>
  )
}

/** Quarter circle showing where the main door opens. */
function DoorSwing({ plan }: { plan: RoomPlan }) {
  const door = plan.openings.find((o) => o.type === 'door' && !o.leadsTo)
  if (!door) return null
  const width = door.to - door.from, { position, rotation } = place(door.side, plan), hinge = along(door.side, door.to)
  return (
    <group position={position} rotation-y={rotation}>
      <mesh position={[hinge, 0.006, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[width - 0.015, width, 40, 1, hinge > 0 ? Math.PI : Math.PI * 1.5, Math.PI / 2]} />
        <meshBasicMaterial color="#6b5a4a" transparent opacity={0.55} />
      </mesh>
    </group>
  )
}

/** Waits for the first drawn frame: Html breaks when it is made while the page itself is still being put together. */
function RoomLabel({ position, name, picked }: { position: [number, number, number]; name: string; picked: boolean }) {
  const [drawn, setDrawn] = useState(false)
  useFrame(() => { if (!drawn) setDrawn(true) })
  return drawn && <Html position={position} center zIndexRange={[1, 0]} className={picked ? 'room-label picked' : 'room-label'}>{name}</Html>
}

/** One room of the flat with its furniture. */
export function Room({ plan, view }: { plan: RoomPlan; view: View }) {
  const items = useRoomItems(plan.id)
  const { wall, floor } = useStore((s) => s.design.finishes[plan.id]) ?? bareFinish(plan.kind)
  const picked = useStore((s) => currentRoom(s).id === plan.id), rooms = useStore((s) => s.design.rooms)
  const issues = useMemo(() => findIssues(plan, items, rooms), [plan, items, rooms])
  const { w, d } = plan, thick = view === 'room' ? WALL : WALL / 2, middle: [number, number] = [w / 2, d / 2]
  const pick = () => { if (view === 'flat' && isFurnished(plan)) useStore.getState().pickRoom(plan.id) }
  return (
    <group position={[plan.x, 0, plan.z]}>
      <mesh geometry={boxGeometry(w + thick * 2, 0.1, d + thick * 2)} material={floorMaterial(floor)} position={[middle[0], -0.05, middle[1]]} receiveShadow
        onClick={(e) => { if (e.delta < 5) pick() }} />
      {SIDES.map((side) => <Wall key={side} plan={plan} side={side} color={wall} view={view} />)}
      {view === 'walk' && <mesh geometry={boxGeometry(w + thick * 2, 0.1, d + thick * 2)} position={[middle[0], HEIGHT + 0.05, middle[1]]}><meshStandardMaterial color="#faf7f1" roughness={1} /></mesh>}
      {view !== 'flat' && <mesh geometry={boxGeometry(w + 0.3, 0.08, d + 0.3)} material={shadowOnly} position={[middle[0], HEIGHT + 0.06, middle[1]]} castShadow />}
      {view !== 'walk' && <DoorSwing plan={plan} />}
      {view === 'flat' && picked && (
        <mesh position={[middle[0], 0.004, middle[1]]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[w, d]} /><meshBasicMaterial color="#12a08d" transparent opacity={0.22} depthWrite={false} />
        </mesh>
      )}
      {view === 'flat' && <RoomLabel position={[middle[0], 0.1, middle[1]]} name={plan.name} picked={picked} />}
      {items.map((i) => <FurnitureItem key={i.id} item={i} problem={!!issues[i.id]} />)}
    </group>
  )
}
