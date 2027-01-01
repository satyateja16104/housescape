import type { ReactNode } from 'react'
import { Box, BRASS, Chair, Cyl, four, legColor, Table, type Look } from './ModelParts'

const LINEN = '#f4efe6'

/** The headboard is at the back (-z). */
function Bed({ w, pillows, level, color }: Look & { w: number; pillows: number }) {
  const d = 2.05, [kind, leg] = legColor[level], wood = level === 'basic' ? '#a9744a' : '#6f4a33'
  const each = (w - 0.12) / pillows
  return (
    <>
      {four(w / 2 - 0.08, d / 2 - 0.1, (x, z, i) => <Cyl key={i} r1={0.028} r2={0.02} h={0.14} at={[x, 0, z]} kind={kind} color={leg} />)}
      <Box size={[w, 0.18, d - 0.06]} at={[0, 0.12, 0.03]} kind={level === 'basic' ? 'wood' : 'fabric'} color={level === 'basic' ? wood : color} r={0.02} />
      <Box size={[w - 0.05, 0.2, d - 0.14]} at={[0, 0.3, 0.02]} kind="fabric" color={LINEN} r={0.06} />
      {/* duvet, folded back below the pillows */}
      <Box size={[w + 0.01, 0.2, d * 0.6]} at={[0, 0.335, d / 2 - d * 0.3 - 0.02]} kind="fabric" color={level === 'basic' ? color : LINEN} r={0.07} />
      <Box size={[w + 0.015, 0.05, 0.26]} at={[0, 0.51, d / 2 - d * 0.6 + 0.1]} kind="fabric" color="#e2d5c0" r={0.025} />
      {level !== 'basic' && <Box size={[w + 0.025, 0.03, 0.5]} at={[0, 0.525, d / 2 - 0.42]} kind="fabric" color={color} r={0.014} />}
      {Array.from({ length: pillows }, (_, i) => (
        <Box key={i} size={[each - 0.06, 0.14, 0.4]} at={[-w / 2 + 0.06 + each * (i + 0.5), 0.48, -d / 2 + 0.34]} rot={[0.35, 0, 0]} kind="fabric" color="#ffffff" r={0.06} />
      ))}
      {level !== 'basic' && <Box size={[0.42, 0.3, 0.12]} at={[0, 0.53, -d / 2 + 0.56]} rot={[-0.35, 0, 0]} kind="fabric" color={color} r={0.055} />}
      {level === 'premium'
        ? Array.from({ length: 6 }, (_, i) => <Box key={i} size={[w / 6 - 0.006, 0.86, 0.1]} at={[-w / 2 + (w / 6) * (i + 0.5), 0.14, -d / 2 + 0.05]} kind="fabric" color={color} r={0.045} />)
        : <Box size={[w, level === 'basic' ? 0.7 : 0.82, level === 'basic' ? 0.04 : 0.09]} at={[0, 0.14, -d / 2 + 0.045]} kind={level === 'basic' ? 'wood' : 'fabric'} color={level === 'basic' ? wood : color} r={level === 'basic' ? 0.01 : 0.04} />}
    </>
  )
}

function Wardrobe({ w, doors, level, color }: Look & { w: number; doors: number }) {
  const door = w / doors
  return (
    <>
      <Box size={[w, 0.07, 0.54]} at={[0, 0, -0.02]} color="#3a332d" />
      <Box size={[w, 2.13, 0.56]} at={[0, 0.07, -0.02]} kind="wood" color={color} r={0.006} />
      {Array.from({ length: doors }, (_, i) => {
        const x = -w / 2 + door * (i + 0.5)
        return (
          <group key={i}>
            <Box size={[door - 0.012, 2.09, 0.02]} at={[x, 0.09, 0.27]} kind={level === 'premium' && i ? 'gloss' : level === 'comfort' ? 'plain' : 'wood'}
              color={level === 'premium' && i ? '#cfd6d6' : level === 'comfort' ? '#efe8dc' : color} r={0.004} />
            {level === 'comfort' && <Box size={[door - 0.16, 1.86, 0.008]} at={[x, 0.2, 0.281]} color="#e6decf" r={0.003} />}
            <Box size={[0.014, level === 'basic' ? 0.16 : 0.5, 0.018]} at={[x + (i === doors - 1 ? -1 : 1) * (door / 2 - 0.07), 1, 0.288]} kind="metal" color={level === 'basic' ? '#8d8f90' : BRASS} />
          </group>
        )
      })}
    </>
  )
}

export const bedroomModels = {
  doubleBed: (p: Look) => <Bed w={1.6} pillows={2} {...p} />,
  singleBed: (p: Look) => <Bed w={1} pillows={1} {...p} />,
  bedsideTable: ({ level, color }: Look) => {
    const [kind, metal] = legColor[level], drawers = level === 'basic' ? 1 : 2, h = 0.34 / drawers
    return (
      <>
        {four(0.18, 0.15, (x, z, i) => <Cyl key={i} r1={0.016} r2={0.011} h={0.13} at={[x, 0, z]} kind={kind} color={metal} />)}
        <Box size={[0.45, 0.37, 0.38]} at={[0, 0.13, -0.01]} kind="wood" color={color} r={0.01} />
        {Array.from({ length: drawers }, (_, i) => (
          <group key={i}>
            <Box size={[0.41, h - 0.02, 0.016]} at={[0, 0.15 + i * h, 0.182]} kind={level === 'premium' ? 'plain' : 'wood'} color={level === 'premium' ? '#efe8dc' : color} r={0.004} />
            <Box size={[0.1, 0.012, 0.014]} at={[0, 0.15 + i * h + h / 2, 0.195]} kind={kind} color={metal} />
          </group>
        ))}
        <Box size={[0.19, 0.03, 0.14]} at={[-0.08, 0.5, 0.05]} rot={[0, 0.3, 0]} color="#4f6167" r={0.004} />
        {level !== 'basic' && <Cyl r1={0.035} r2={0.045} h={0.1} at={[0.12, 0.5, -0.06]} color="#d8cbb8" />}
      </>
    )
  },
  wardrobe: (p: Look) => <Wardrobe w={1.8} doors={p.level === 'premium' ? 2 : 3} {...p} />,
  smallWardrobe: (p: Look) => <Wardrobe w={1.2} doors={2} {...p} />,
  desk: ({ level, color }: Look) => (
    <>
      <group position-z={-0.25}>
        <Table w={1.1} d={0.55} h={0.75} level={level} color={color} />
        {level !== 'basic' && <Box size={[0.34, 0.12, 0.42]} at={[0.34, 0.59, 0]} kind="wood" color={color} r={0.006} />}
        <Box size={[0.33, 0.016, 0.23]} at={[-0.08, 0.75, 0.05]} kind="metal" color="#9da3a6" r={0.004} />
        <Box size={[0.33, 0.22, 0.012]} at={[-0.08, 0.76, -0.1]} rot={[-0.25, 0, 0]} kind="gloss" color="#1c1d1e" r={0.004} />
        <Cyl r1={0.035} r2={0.03} h={0.1} at={[-0.42, 0.75, -0.12]} color="#b9714f" />
      </group>
      <group position={[-0.08, 0, 0.27]} rotation-y={Math.PI}><Chair level={level} color={color} /></group>
    </>
  ),
} satisfies Record<string, (look: Look) => ReactNode>
