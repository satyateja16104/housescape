import type { PointerEvent } from 'react'
import { WALL, type Side } from '../data/flat'
import { usePlanDraft } from '../lib/planDraft'
import { changeOpening, fromDraft, moveWall, runsAlongX, SIDES, snapWall, spanOf, wallAt, type Draft, type DraftOpening, type DraftRoom } from '../lib/planEdits'
import { emptyDesign } from '../store'
import { PlanDrawing } from './PlanDrawing'

/** Calls `change` with the draft from before and how far the pointer has moved, in metres. A whole drag is one undo step. */
const dragging = (change: (before: Draft, right: number, down: number) => Draft) => (e: PointerEvent<SVGElement>) => {
  const { draft: before, show, endDrag } = usePlanDraft.getState()
  const target: SVGElement = e.currentTarget, metres = 1 / target.ownerSVGElement!.getScreenCTM()!.a, { clientX, clientY } = e
  const over = new AbortController(), { signal } = over
  const end = () => { over.abort(); endDrag(before!) }
  target.setPointerCapture(e.pointerId)
  target.addEventListener('pointermove', (m) => show(change(before!, (m.clientX - clientX) * metres, (m.clientY - clientY) * metres)), { signal })
  target.addEventListener('pointerup', end, { signal })
  target.addEventListener('pointercancel', end, { signal })
}

const wallMiddle = (room: DraftRoom, side: Side) => wallAt(room, side) + (side === 'S' || side === 'E' ? WALL / 2 : -WALL / 2)

function RoomLabel({ room }: { room: DraftRoom }) {
  const size = Math.min(0.28, (room.w / Math.max(room.name.length, 11)) * 1.6)
  return (
    <text className="label" x={room.x + room.w / 2} y={room.z + room.d / 2} fontSize={size}>
      {room.name}<tspan x={room.x + room.w / 2} dy="1.25em">{room.w.toFixed(2)} × {room.d.toFixed(2)} m</tspan>
    </text>
  )
}

function OpeningHandle({ draft, opening, picked }: { draft: Draft; opening: DraftOpening; picked: boolean }) {
  const span = spanOf(draft, opening)
  if (!span) return null
  const { key, room, side, type, leadsTo } = opening, across = runsAlongX(side)
  const at = wallMiddle(draft.rooms.find((r) => r.key === room)!, side)
  const ends = across ? { x1: span[0], x2: span[1], y1: at, y2: at } : { y1: span[0], y2: span[1], x1: at, x2: at }
  return (
    <line
      className={`handle ${type === 'door' && !leadsTo ? 'main-door' : type} ${across ? 'sideways' : 'upright'}`} aria-pressed={picked} {...ends}
      onPointerDown={(e) => {
        const { room: shown, select } = usePlanDraft.getState()
        select(shown === leadsTo ? shown! : room, key)
        dragging((before, right, down) => {
          const by = across ? right : down
          return changeOpening(before, key, { from: span[0] + by, to: span[1] + by })
        })(e)
      }}
    />
  )
}

/** The plan from above. Rooms, doors and windows can be picked, and walls and openings dragged.
 * The panel beside it does the same without a mouse. */
export function PlanEditor({ draft }: { draft: Draft }) {
  const shown = usePlanDraft((s) => s.room), opening = usePlanDraft((s) => s.opening), { select } = usePlanDraft.getState()
  const left = Math.min(...draft.rooms.map((r) => r.x)), top = Math.min(...draft.rooms.map((r) => r.z))
  const picked = draft.rooms.find((r) => r.key === shown)
  return (
    <PlanDrawing design={emptyDesign(fromDraft(draft))} label="The floor plan as it is now">
      <g transform={`translate(${-left} ${-top})`}>
        {draft.rooms.map((r) => (
          <g key={r.key} className="room" aria-pressed={r === picked} onClick={() => select(r.key)}>
            <rect x={r.x} y={r.z} width={r.w} height={r.d} />
            <RoomLabel room={r} />
          </g>
        ))}
        {picked && SIDES.map((side) => {
          const at = wallMiddle(picked, side), across = runsAlongX(side)
          const ends = across ? { x1: picked.x, x2: picked.x + picked.w, y1: at, y2: at } : { x1: at, x2: at, y1: picked.z, y2: picked.z + picked.d }
          return (
            <g key={side} className="wall-handle">
              <line {...ends} />
              <line className={`grab ${across ? 'upright' : 'sideways'}`} {...ends}
                onPointerDown={dragging((before, right, down) => moveWall(before, picked.key, side, snapWall(before, picked.key, side, across ? down : right)))} />
            </g>
          )
        })}
        {draft.openings.map((o) => <OpeningHandle key={o.key} draft={draft} opening={o} picked={o.key === opening} />)}
      </g>
    </PlanDrawing>
  )
}
