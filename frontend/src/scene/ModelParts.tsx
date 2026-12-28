// Shapes that several furniture models are built from.
import type { ReactNode } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import type { Level } from '../data/catalogue'
import { boxGeometry, leafGeometry, material, type Kind } from './materials'

export type V3 = [number, number, number]
/** How an item looks: its price level and colour. */
export type Look = { level: Level; color: string }
type MeshProps = Omit<ThreeElements['mesh'], 'position' | 'rotation'>

/** A box measured in metres. `at` is the middle of its bottom face. */
export function Box({ size: [w, h, d], at = [0, 0, 0], kind = 'plain', color, r = 0, rot, ...rest }:
  { size: V3; at?: V3; kind?: Kind; color: string; r?: number; rot?: V3 } & MeshProps) {
  return (
    <mesh geometry={boxGeometry(w, h, d, r)} material={material(kind, color)}
      position={[at[0], at[1] + h / 2, at[2]]} rotation={rot} castShadow receiveShadow {...rest} />
  )
}
export function Cyl({ r1, r2 = r1, h, at = [0, 0, 0], kind = 'plain', color, open = false }:
  { r1: number; r2?: number; h: number; at?: V3; kind?: Kind; color: string; open?: boolean }) {
  return (
    <mesh material={material(kind, color)} position={[at[0], at[1] + h / 2, at[2]]} castShadow receiveShadow>
      <cylinderGeometry args={[r1, r2, h, 36, 1, open]} />
    </mesh>
  )
}

export const BRASS = '#b8935a', BLACK = '#2a2b2c'
export const legColor: Record<Level, [Kind, string]> = { basic: ['plain', BLACK], comfort: ['wood', '#6f4a33'], premium: ['metal', BRASS] }
export const four = (x: number, z: number, fn: (x: number, z: number, i: number) => ReactNode) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => fn(a * x, b * z, i))

export function Table({ w, d, h, color, level, shelf }: { w: number; d: number; h: number; color: string; level: Level; shelf?: boolean }) {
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

export function Leaves({ n, len, wide, at }: { n: number; len: number; wide: number; at: V3 }) {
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

/** A chair that faces +z. */
export function Chair({ level, color }: Look) {
  const [kind, leg] = legColor[level], padded = level !== 'basic', seat = padded ? '#d8cbb8' : color
  return (
    <>
      {four(0.17, 0.17, (x, z, i) => <Box key={i} size={[0.03, 0.44, 0.03]} at={[x, 0, z]} kind={level === 'comfort' ? 'wood' : kind} color={level === 'comfort' ? color : leg} r={0.006} />)}
      <Box size={[0.42, padded ? 0.07 : 0.03, 0.42]} at={[0, 0.43, 0]} kind={padded ? 'fabric' : 'wood'} color={seat} r={padded ? 0.03 : 0.01} />
      {!padded && [-0.17, 0.17].map((x) => <Box key={x} size={[0.03, 0.4, 0.03]} at={[x, 0.45, -0.18]} rot={[-0.1, 0, 0]} kind="wood" color={color} r={0.006} />)}
      <Box size={[0.4, padded ? 0.36 : 0.12, padded ? 0.05 : 0.025]} at={[0, padded ? 0.48 : 0.7, -0.195]} rot={[-0.1, 0, 0]} kind={padded ? 'fabric' : 'wood'} color={seat} r={padded ? 0.024 : 0.01} />
    </>
  )
}
