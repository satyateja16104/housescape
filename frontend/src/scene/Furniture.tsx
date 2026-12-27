import type { ReactNode } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import { CATALOGUE, type ItemType, type Level } from '../data/catalogue'
import { boxGeometry, curtainGeometry, leafGeometry, material, rugTexture, type Kind } from './materials'

type V3 = [number, number, number]
type MeshProps = Omit<ThreeElements['mesh'], 'position' | 'rotation'>

/** A box measured in metres. `at` is the middle of its bottom face. */
export function Box({ size: [w, h, d], at = [0, 0, 0], kind = 'plain', color, r = 0, rot, ...rest }:
  { size: V3; at?: V3; kind?: Kind; color: string; r?: number; rot?: V3 } & MeshProps) {
  return (
    <mesh geometry={boxGeometry(w, h, d, r)} material={material(kind, color)}
      position={[at[0], at[1] + h / 2, at[2]]} rotation={rot} castShadow receiveShadow {...rest} />
  )
}
function Cyl({ r1, r2 = r1, h, at = [0, 0, 0], kind = 'plain', color, open = false }:
  { r1: number; r2?: number; h: number; at?: V3; kind?: Kind; color: string; open?: boolean }) {
  return (
    <mesh material={material(kind, color)} position={[at[0], at[1] + h / 2, at[2]]} castShadow receiveShadow>
      <cylinderGeometry args={[r1, r2, h, 36, 1, open]} />
    </mesh>
  )
}

const BRASS = '#b8935a', BLACK = '#2a2b2c'
const legColor: Record<Level, [Kind, string]> = { basic: ['plain', BLACK], comfort: ['wood', '#6f4a33'], premium: ['metal', BRASS] }
const four = (x: number, z: number, fn: (x: number, z: number, i: number) => ReactNode) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => fn(a * x, b * z, i))

function Seat({ w, d, color, level, seats }: { w: number; d: number; color: string; level: Level; seats: number }) {
  const [kind, leg] = legColor[level], soft = level === 'basic' ? 0.03 : level === 'comfort' ? 0.06 : 0.085
  const arm = level === 'premium' ? 0.13 : 0.16, inner = w - arm * 2, each = inner / seats
  const accent = color === '#c9a15a' ? '#b9714f' : '#c9a15a'
  return (
    <>
      {four(w / 2 - 0.09, d / 2 - 0.09, (x, z, i) => <Cyl key={i} r1={0.02} r2={0.014} h={0.13} at={[x, 0, z]} kind={kind} color={leg} />)}
      <Box size={[w, 0.2, d]} at={[0, 0.12, 0]} kind="fabric" color={color} r={0.04} />
      <Box size={[w, 0.66, 0.2]} at={[0, 0.14, -d / 2 + 0.1]} kind="fabric" color={color} r={0.07} />
      {[-1, 1].map((s) => <Box key={s} size={[arm, 0.46, d]} at={[s * (w / 2 - arm / 2), 0.14, 0]} kind="fabric" color={color} r={0.06} />)}
      {Array.from({ length: seats }, (_, i) => {
        const x = -inner / 2 + each * (i + 0.5)
        return (
          <group key={i}>
            <Box size={[each - 0.01, 0.17, d - 0.24]} at={[x, 0.3, 0.1]} kind="fabric" color={color} r={soft} />
            <Box size={[each - 0.02, 0.42, 0.18]} at={[x, 0.42, -d / 2 + 0.27]} rot={[-0.16, 0, 0]} kind="fabric" color={color} r={soft + 0.01} />
          </group>
        )
      })}
      {level !== 'basic' && (
        <>
          <Box size={[0.4, 0.4, 0.13]} at={[-inner / 2 + (seats > 1 ? 0.22 : inner / 2), 0.46, -0.02]} rot={[-0.3, seats > 1 ? 0.28 : 0, 0]} kind="fabric" color={accent} r={0.06} />
          {seats > 1 && <Box size={[0.38, 0.38, 0.13]} at={[inner / 2 - 0.22, 0.46, -0.02]} rot={[-0.3, -0.28, 0]} kind="fabric" color="#e9dfcd" r={0.06} />}
        </>
      )}
    </>
  )
}

function Table({ w, d, h, color, level, shelf }: { w: number; d: number; h: number; color: string; level: Level; shelf?: boolean }) {
  const [kind, leg] = legColor[level], t = level === 'basic' ? 0.025 : 0.04
  return (
    <>
      <Box size={[w, t, d]} at={[0, h - t, 0]} kind="wood" color={color} r={0.012} />
      {level === 'premium' && <Box size={[w - 0.16, 0.012, d - 0.16]} at={[0, h - 0.004, 0]} kind="gloss" color="#ece7dd" />}
      {four(w / 2 - 0.05, d / 2 - 0.05, (x, z, i) => <Box key={i} size={[0.035, h - t, 0.035]} at={[x, 0, z]} kind={level === 'comfort' ? 'wood' : kind} color={level === 'comfort' ? color : leg} r={0.006} />)}
      {shelf && level !== 'basic' && <Box size={[w - 0.1, 0.02, d - 0.1]} at={[0, 0.13, 0]} kind="wood" color={color} />}
    </>
  )
}

function Books({ at, n, seed }: { at: V3; n: number; seed: number }) {
  const cols = ['#b9714f', '#4f6167', '#c9a15a', '#e6ddcd', '#7c8c78', '#6b4a3a']
  let x = at[0]
  return Array.from({ length: n }, (_, i) => {
    const k = ((seed + i) * 7919) % 97, t = 0.022 + (k % 5) * 0.005, h = 0.19 + (k % 7) * 0.012, px = x + t / 2
    x += t + 0.002
    return <Box key={i} size={[t, h, 0.16]} at={[px, at[1], at[2]]} color={cols[k % 6]} r={0.002} />
  })
}

const models: Record<ItemType, (p: { level: Level; color: string }) => ReactNode> = {
  sofa: (p) => <Seat w={2.1} d={0.85} seats={3} {...p} />,
  armchair: (p) => <Seat w={0.8} d={0.8} seats={1} {...p} />,
  coffeeTable: ({ level, color }) => (
    <>
      <Table w={1} d={0.55} h={0.4} level={level} color={color} shelf />
      <Box size={[0.26, 0.025, 0.19]} at={[-0.24, 0.402, 0.03]} rot={[0, 0.2, 0]} color="#4f6167" r={0.004} />
      <Box size={[0.23, 0.02, 0.16]} at={[-0.24, 0.427, 0.03]} rot={[0, -0.1, 0]} color="#e6ddcd" r={0.004} />
      <Cyl r1={0.055} r2={0.04} h={0.09} at={[0.22, 0.4, -0.05]} color="#d8cbb8" />
      <Leaves n={10} len={0.17} wide={0.035} at={[0.22, 0.48, -0.05]} />
    </>
  ),
  sideTable: ({ level, color }) => <Table w={0.42} d={0.42} h={0.52} level={level} color={color} shelf />,
  tvUnit: ({ level, color }) => {
    const n = level === 'basic' ? 2 : 3, [kind, metal] = legColor[level === 'basic' ? 'basic' : 'premium']
    return (
      <>
        {level === 'premium' && (
          <group>
            <Box size={[1.6, 2.1, 0.02]} at={[0, 0.3, -0.19]} color="#3a2c22" />
            {Array.from({ length: 29 }, (_, i) => <Box key={i} size={[0.034, 2.1, 0.02]} at={[-0.77 + i * 0.055, 0.3, -0.172]} kind="wood" color={color} />)}
          </group>
        )}
        <Box size={[1.6, 0.33, 0.38]} at={[0, 0.12, 0]} kind="wood" color={color} r={0.008} />
        {Array.from({ length: n }, (_, i) => {
          const w = 1.6 / n, x = -0.8 + w * (i + 0.5)
          return (
            <group key={i}>
              <Box size={[w - 0.012, 0.29, 0.018]} at={[x, 0.14, 0.191]} kind={level === 'basic' ? 'wood' : 'plain'} color={level === 'basic' ? color : '#efe8dc'} r={0.004} />
              <Box size={[0.13, 0.012, 0.014]} at={[x, 0.36, 0.207]} kind={kind} color={metal} />
            </group>
          )
        })}
        {[-0.65, 0.65].map((x) => <Box key={x} size={[0.04, 0.12, 0.3]} at={[x, 0, 0]} kind={kind} color={metal} />)}
        {/* The television is shown for scale and is not in the budget. */}
        <Box size={[1.24, 0.71, 0.035]} at={[0, 0.78, -0.14]} kind="gloss" color="#141516" r={0.008} />
        <Box size={[0.6, 0.055, 0.08]} at={[0, 0.45, 0.02]} color="#1c1d1e" r={0.015} />
        <Cyl r1={0.05} r2={0.065} h={0.2} at={[-0.66, 0.45, 0]} color="#b9714f" />
      </>
    )
  },
  bookshelf: ({ level, color }) => {
    const metal = level === 'premium', levels = [0.06, 0.41, 0.76, 1.11, 1.46]
    return (
      <>
        {metal
          ? four(0.385, 0.135, (x, z, i) => <Box key={i} size={[0.022, 1.8, 0.022]} at={[x, 0, z]} kind="metal" color={BRASS} />)
          : [-1, 1].map((s) => <Box key={s} size={[0.022, 1.8, 0.3]} at={[s * 0.389, 0, 0]} kind="wood" color={color} />)}
        {[...levels, 1.778].map((y) => <Box key={y} size={[0.77, 0.022, 0.3]} at={[0, y, 0]} kind="wood" color={color} />)}
        {level !== 'premium' && <Box size={[0.77, 1.74, 0.008]} at={[0, 0.05, -0.144]} kind="wood" color={color} />}
        <Books at={[-0.35, 1.482, -0.02]} n={9} seed={3} />
        <Books at={[-0.02, 1.132, -0.02]} n={11} seed={21} />
        <Books at={[-0.35, 0.432, -0.02]} n={12} seed={40} />
        <Cyl r1={0.05} r2={0.07} h={0.18} at={[-0.22, 1.132, 0]} color="#7c8c78" />
        <Box size={[0.3, 0.2, 0.22]} at={[0.18, 0.782, 0]} kind="fabric" color="#d8cbb8" r={0.02} />
        <Box size={[0.32, 0.24, 0.24]} at={[0.18, 0.082, 0]} kind="fabric" color="#c9a15a" r={0.02} />
        <Cyl r1={0.06} r2={0.045} h={0.1} at={[0.22, 1.482, 0]} color="#ece6da" />
        <Leaves n={9} len={0.15} wide={0.035} at={[0.22, 1.57, 0]} />
      </>
    )
  },
  rug: ({ level, color }) => (
    <mesh geometry={boxGeometry(2, level === 'basic' ? 0.008 : 0.016, 1.4)} position-y={0.008} receiveShadow
      material={[1, 1, 0, 1, 1, 1].map((side) => (side ? material('fabric', color) : rugTop(color)))} />
  ),
  lamp: ({ level, color }) => {
    const [kind, metal] = legColor[level]
    return (
      <>
        <Cyl r1={0.13} h={0.02} kind={kind} color={metal} />
        {level === 'comfort'
          ? [0, 1, 2].map((i) => <group key={i} rotation-y={(i * Math.PI * 2) / 3}><Box size={[0.022, 1.28, 0.022]} at={[0, 0.02, 0.07]} rot={[-0.09, 0, 0]} kind="wood" color="#8a5d3d" /></group>)
          : <Cyl r1={0.012} h={1.26} at={[0, 0.02, 0]} kind={kind} color={metal} />}
        <Cyl r1={level === 'basic' ? 0.12 : 0.14} r2={0.19} h={0.27} at={[0, 1.27, 0]} kind="glow" color={color} open />
        <pointLight position={[0, 1.4, 0]} color="#ffc98a" intensity={1.4} distance={3.5} decay={1.8} />
      </>
    )
  },
  plant: ({ level, color }) => (
    <>
      <Cyl r1={0.15} r2={0.115} h={0.3} at={[0, level === 'premium' ? 0.14 : 0, 0]} color={color} />
      {level === 'premium' && four(0.1, 0.1, (x, z, i) => <Cyl key={i} r1={0.012} h={0.16} at={[x, 0, z]} kind="wood" color="#6f4a33" />)}
      <Cyl r1={0.138} h={0.01} at={[0, level === 'premium' ? 0.425 : 0.285, 0]} color="#3b2a1e" />
      <Leaves n={level === 'basic' ? 14 : 24} len={level === 'premium' ? 0.66 : 0.76} wide={0.12} at={[0, level === 'premium' ? 0.42 : 0.28, 0]} />
    </>
  ),
  curtains: ({ level, color }) => (
    <>
      <mesh material={material('metal', level === 'basic' ? '#8d8f90' : BRASS)} position={[0, 2.38, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 2.6, 12]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={curtainGeometry(`${level === 'basic' ? 0.32 : 0.42}|2.32`)} material={material('fabric', color)} position={[s * 1.05, 1.2, 0]} castShadow receiveShadow />
      ))}
      {level === 'premium' && <mesh geometry={curtainGeometry('1.75|2.32')} position={[0, 1.2, -0.035]}><meshStandardMaterial color="#fffaf0" transparent opacity={0.32} depthWrite={false} side={2} /></mesh>}
    </>
  ),
}

// The rug pattern is drawn once over the whole rug, so its UVs run 0 to 1.
const rugTop = (color: string) => {
  const m = rugTexture(color)
  m.map!.repeat.set(1 / 2, 1 / 1.4)
  m.map!.offset.set(0.5, 0.5)
  return m
}

function Leaves({ n, len, wide, at }: { n: number; len: number; wide: number; at: V3 }) {
  return (
    <group position={at}>
      {Array.from({ length: n }, (_, i) => {
        const outer = i / n
        return (
          <mesh key={i} geometry={leafGeometry([+(len * (1 - outer * 0.3)).toFixed(3), wide, +(0.15 + outer * 0.85).toFixed(2)].join('|'))}
            material={material('leaf', i % 3 ? '#4c7a42' : '#6c9550')} rotation-y={i * 2.4} castShadow receiveShadow />
        )
      })}
    </group>
  )
}

export function Model({ type, level, color }: { type: ItemType; level: Level; color: string }) {
  return models[type]({ level, color })
}

/** An invisible box round the item, so thin legs and leaves are easy to click. */
export function HitBox({ type }: { type: ItemType }) {
  const [w, d, h] = CATALOGUE[type].size
  return (
    <mesh position={[0, h / 2, 0]}>
      <boxGeometry args={[w, h, d]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  )
}
