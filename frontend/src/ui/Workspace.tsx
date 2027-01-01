import { useEffect, type ReactNode } from 'react'
import { Scene } from '../scene/Scene'
import { currentRoom, useStore, type View } from '../store'
import { ViewSwitch } from './ViewSwitch'

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches?.('input, select, textarea')) return
      const s = useStore.getState(), key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
        e.preventDefault()
        if (key === 'y' || e.shiftKey) s.redo()
        else s.undo()
      } else if (e.ctrlKey || e.metaKey || e.altKey) return
      else if (key === 'escape') s.select(null)
      else if (s.selected && (key === 'delete' || key === 'backspace')) s.remove(s.selected)
      else if (s.selected && key === 'r') s.rotate(s.selected, e.shiftKey ? -15 : 15)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

const HINTS: Record<View, string> = {
  flat: 'Click a room to edit it. Drag the background to look around.',
  room: 'Drag furniture to move it. Press R to turn it. Drag the background to look around.',
  walk: 'Drag to look around. Use W A S D or the arrow keys to walk through the flat.',
}

/** The 3D view with its buttons, and `children` in the panel beside it. */
export function Workspace({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  useShortcuts()
  const room = useStore(currentRoom)
  const view = useStore((s) => s.view), canUndo = useStore((s) => s.past.length > 0), canRedo = useStore((s) => s.future.length > 0)
  const { undo, redo, reset } = useStore.getState()
  return (
    <div className="app">
      <main>
        <Scene />
        <header className="toolbar">
          <div className="title">
            <h1>{title}</h1>
            <p>{subtitle ?? `${room.name}, ${Math.round(room.w * 1000)} × ${Math.round(room.d * 1000)} mm`}</p>
          </div>
          <ViewSwitch />
          <div className="actions">
            <button onClick={undo} disabled={!canUndo}>Undo</button>
            <button onClick={redo} disabled={!canRedo}>Redo</button>
            <button onClick={reset}>Start over</button>
          </div>
        </header>
        <p className="hint">{HINTS[view]}</p>
      </main>
      <aside>{children}</aside>
    </div>
  )
}
