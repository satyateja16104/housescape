import type { ReactNode } from 'react'
import type { Level } from '../data/catalogue'
import { Box, BRASS, Chair, Cyl, Leaves, legColor, Table, type Look } from './ModelParts'

const WORKTOP: Record<Level, string> = { basic: '#5a5450', comfort: '#ded8cc', premium: '#f2efe9' }

/** A row of cabinets of this width, with a door each, a dark plinth, and handles. */
function Cabinets({ w, n, y, h, d, back, level, color }: Look & { w: number; n: number; y: number; h: number; d: number; back: number }) {
  const each = w / n, front = back + d
  return (
    <>
      <Box size={[w, h, d - 0.02]} at={[0, y, back + d / 2 - 0.01]} color="#e6dfd2" />
      {Array.from({ length: n }, (_, i) => {
        const x = -w / 2 + each * (i + 0.5)
        return (
          <group key={i}>
            <Box size={[each - 0.008, h - 0.008, 0.02]} at={[x, y + 0.004, front - 0.01]} kind={level === 'premium' ? 'gloss' : 'plain'} color={color} r={0.004} />
            {level === 'comfort' && <Box size={[each - 0.11, h - 0.11, 0.006]} at={[x, y + 0.055, front + 0.002]} color={color} r={0.002} />}
            <Box size={[level === 'basic' ? 0.1 : 0.2, 0.012, 0.02]} at={[x, y > 1 ? y + 0.04 : y + h - 0.06, front + 0.012]} kind="metal" color={level === 'premium' ? BRASS : '#8d8f90'} />
          </group>
        )
      })}
    </>
  )
}

export const kitchenDiningModels = {
  diningSet: ({ level, color }: Look) => (
    <>
      <Table w={1.2} d={0.75} h={0.75} level={level} color={color} />
      {[-0.3, 0.3].flatMap((x) => [-1, 1].map((s) => (
        <group key={`${x}${s}`} position={[x, 0, s * 0.5]} rotation-y={s > 0 ? Math.PI : 0}><Chair level={level} color={color} /></group>
      )))}
      <Cyl r1={0.06} r2={0.045} h={0.11} at={[0, 0.75, 0]} color="#d8cbb8" />
      <Leaves n={12} len={0.24} wide={0.045} at={[0, 0.85, 0]} />
      {level !== 'basic' && [-0.3, 0.3].flatMap((x) => [-0.2, 0.2].map((z) => <Cyl key={`${x}${z}`} r1={0.11} h={0.012} at={[x, 0.752, z]} color="#f7f3ea" />))}
    </>
  ),
  kitchenCounter: ({ level, color }: Look) => (
    <>
      <Box size={[1.78, 0.1, 0.5]} at={[0, 0, -0.04]} color="#3a332d" />
      <Cabinets w={1.8} n={3} y={0.1} h={0.76} d={0.58} back={-0.3} level={level} color={color} />
      <Box size={[1.8, 0.04, 0.6]} at={[0, 0.86, 0]} kind="gloss" color={WORKTOP[level]} r={0.004} />
      <Box size={[1.8, 0.1, 0.015]} at={[0, 0.9, -0.292]} kind="gloss" color={WORKTOP[level]} />
      {/* sink and tap, then the hob */}
      <Box size={[0.52, 0.006, 0.38]} at={[-0.45, 0.899, 0.02]} kind="metal" color="#a9aeb0" r={0.002} />
      <Box size={[0.44, 0.004, 0.3]} at={[-0.45, 0.904, 0.03]} color="#5e6466" />
      <Cyl r1={0.012} h={0.26} at={[-0.45, 0.9, -0.2]} kind="metal" color={level === 'premium' ? BRASS : '#b9bec0'} />
      <Box size={[0.02, 0.02, 0.17]} at={[-0.45, 1.15, -0.12]} kind="metal" color={level === 'premium' ? BRASS : '#b9bec0'} r={0.008} />
      <Box size={[0.58, 0.012, 0.42]} at={[0.45, 0.9, 0.01]} kind="gloss" color="#17181a" r={0.004} />
      {[0.32, 0.58].flatMap((x) => [-0.09, 0.11].map((z) => <Cyl key={`${x}${z}`} r1={0.065} h={0.014} at={[x, 0.912, z]} kind="metal" color="#3a3c3e" />))}
      <Cyl r1={0.045} r2={0.04} h={0.13} at={[-0.02, 0.9, -0.17]} color="#b9714f" />
      <Leaves n={9} len={0.16} wide={0.03} at={[-0.02, 1.01, -0.17]} />
    </>
  ),
  kitchenStorage: ({ level, color }: Look) => (
    <>
      <Box size={[1.18, 0.1, 0.5]} at={[0, 0, -0.04]} color="#3a332d" />
      <Cabinets w={1.2} n={2} y={0.1} h={0.76} d={0.58} back={-0.3} level={level} color={color} />
      <Box size={[1.2, 0.04, 0.6]} at={[0, 0.86, 0]} kind="gloss" color={WORKTOP[level]} r={0.004} />
      <Box size={[1.2, 0.56, 0.012]} at={[0, 0.9, -0.294]} kind="gloss" color={level === 'basic' ? '#e9e4da' : '#dfe5e3'} />
      <Cabinets w={1.2} n={2} y={1.46} h={0.64} d={0.35} back={-0.3} level={level} color={color} />
      {[-0.45, -0.33, -0.21].map((x, i) => <Cyl key={x} r1={0.045} h={0.13 + i * 0.03} at={[x, 0.9, -0.18]} color={['#c9a15a', '#e6ddcd', '#7c8c78'][i]} />)}
      {level !== 'basic' && <Cyl r1={0.05} r2={0.075} h={0.17} at={[0.32, 0.9, -0.06]} kind="metal" color={level === 'premium' ? BRASS : '#b9bec0'} />}
    </>
  ),
  shoeCabinet: ({ level, color }: Look) => {
    const [kind, metal] = legColor[level]
    return (
      <>
        <Box size={[0.76, 0.08, 0.3]} at={[0, 0, -0.01]} color="#3a332d" />
        <Box size={[0.8, 0.92, 0.33]} at={[0, 0.08, -0.01]} kind="wood" color={color} r={0.008} />
        {[-0.2, 0.2].map((x) => (
          <group key={x}>
            <Box size={[0.385, 0.86, 0.016]} at={[x, 0.11, 0.162]} kind={level === 'basic' ? 'wood' : 'plain'} color={level === 'basic' ? color : '#efe8dc'} r={0.004} />
            {level === 'premium' && Array.from({ length: 10 }, (_, i) => <Box key={i} size={[0.33, 0.05, 0.01]} at={[x, 0.16 + i * 0.077, 0.172]} kind="wood" color={color} r={0.004} />)}
            <Box size={[0.012, 0.12, 0.016]} at={[x - Math.sign(x) * 0.16, 0.5, 0.176]} kind={kind} color={metal} />
          </group>
        ))}
        <Cyl r1={0.06} r2={0.045} h={0.11} at={[-0.24, 1, 0]} color="#ece6da" />
        <Leaves n={10} len={0.2} wide={0.04} at={[-0.24, 1.1, 0]} />
        <Cyl r1={0.11} r2={0.08} h={0.035} at={[0.18, 1, 0.02]} color="#b9714f" />
      </>
    )
  },
} satisfies Record<string, (look: Look) => ReactNode>
