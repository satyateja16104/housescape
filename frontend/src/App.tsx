import { useEffect } from 'react'
import { roomById } from './data/flat'
import { Scene } from './scene/Scene'
import { useStore, type View } from './store'
import { Login } from './ui/Login'
import { Panel } from './ui/Panel'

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
const VIEWS: { id: View; name: string }[] = [{ id: 'flat', name: 'Whole flat' }, { id: 'room', name: 'One room' }, { id: 'walk', name: 'Walk inside' }]

export default function App() {
  useShortcuts()
  const room = useStore((s) => roomById(s.room))
  const view = useStore((s) => s.view), canUndo = useStore((s) => s.past.length > 0), canRedo = useStore((s) => s.future.length > 0)
  const { set, undo, redo, reset } = useStore.getState()
  return (
    <div className="app">
      <main>
        <Scene />
        <header>
          <div className="title">
            <h1>Housescape</h1>
            <p>{room.name}, {Math.round(room.w * 1000)} × {Math.round(room.d * 1000)} mm</p>
          </div>
          <div className="segments" role="group" aria-label="View">
            {VIEWS.map((v) => <button key={v.id} aria-pressed={view === v.id} onClick={() => set({ view: v.id })}>{v.name}</button>)}
          </div>
          <div className="actions">
            <button onClick={undo} disabled={!canUndo}>Undo</button>
            <button onClick={redo} disabled={!canRedo}>Redo</button>
            <button onClick={reset}>Start over</button>
            <Login />
          </div>
        </header>
        <p className="hint">{HINTS[view]}</p>
      </main>
      <Panel />
    </div>
  )
}
