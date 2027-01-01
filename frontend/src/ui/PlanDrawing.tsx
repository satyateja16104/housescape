import type { ReactNode } from 'react'
import { CATALOGUE, FLOORS } from '../data/catalogue'
import { flatSize, WALL, type Opening, type RoomPlan } from '../data/flat'
import { corners } from '../lib/layout'
import { itemsIn, type Design } from '../store'

const EDGE = WALL * 2

/** An opening as a line in the middle of its wall. */
function line({ w, d }: RoomPlan, { side, from, to }: Opening) {
  const half = WALL / 2
  return {
    N: { x1: from, x2: to, y1: -half, y2: -half },
    S: { x1: from, x2: to, y1: d + half, y2: d + half },
    W: { y1: from, y2: to, x1: -half, x2: -half },
    E: { y1: from, y2: to, x1: w + half, x2: w + half },
  }[side]
}

/** A design from above, in 2D. `children` are drawn on top, in metres. */
export function PlanDrawing({ design, label, children }: { design: Design; label: string; children?: ReactNode }) {
  const { rooms } = design, { w, d } = flatSize(rooms)
  return (
    <svg className="plan" viewBox={[-EDGE, -EDGE, w + 2 * EDGE, d + 2 * EDGE].join(' ')} role="img" aria-label={label}>
      {rooms.map((r) => <rect key={r.id} className="walls" x={r.x - WALL} y={r.z - WALL} width={r.w + 2 * WALL} height={r.d + 2 * WALL} />)}
      {rooms.map((r) => {
        const floor = FLOORS.find((f) => f.id === design.finishes[r.id]?.floor)
        const items = itemsIn(design.items, r.id)
        return (
          <g key={r.id} transform={`translate(${r.x} ${r.z})`}>
            <rect className="floor" width={r.w} height={r.d} style={{ fill: floor?.color }} />
            {r.openings.map((o) => <line key={o.side + o.from} className={o.type} strokeWidth={WALL * 1.2} {...line(r, o)} />)}
            {items.sort((a, b) => Number(CATALOGUE[b.type].flat ?? false) - Number(CATALOGUE[a.type].flat ?? false)).map((i) => (
              <polygon key={i.id} points={corners(i).map((p) => p.join(',')).join(' ')} fill={i.color} />
            ))}
          </g>
        )
      })}
      {children}
    </svg>
  )
}
