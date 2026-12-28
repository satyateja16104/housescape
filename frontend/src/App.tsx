import { useEffect } from 'react'
import { LIVING } from './data/flat'
import { Scene } from './scene/Scene'
import { useStore, type View } from './store'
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

const VIEWS: { id: View; name: string }[] = [{ id: 'overview', name: 'From above' }, { id: 'walk', name: 'Walk inside' }]

export default function App() {
  useShortcuts()
  const view = useStore((s) => s.view), canUndo = useStore((s) => s.past.length > 0), canRedo = useStore((s) => s.future.length > 0)
  const { set, undo, redo, reset } = useStore.getState()
  return (
    <div className="app">
      <main>
        <Scene />
        <header>
          <div className="title">
            <h1>Housescape</h1>
            <p>{LIVING.name}, {Math.round(LIVING.w * 1000)} × {Math.round(LIVING.d * 1000)} mm</p>
          </div>
          <div className="segments" role="group" aria-label="View">
            {VIEWS.map((v) => <button key={v.id} aria-pressed={view === v.id} onClick={() => set({ view: v.id })}>{v.name}</button>)}
          </div>
          <div className="actions">
            <button onClick={undo} disabled={!canUndo}>Undo</button>
            <button onClick={redo} disabled={!canRedo}>Redo</button>
            <button onClick={reset}>Start over</button>
          </div>
        </header>
        <p className="hint">{view === 'walk'
          ? 'Drag to look around. Use W A S D or the arrow keys to walk.'
          : 'Drag furniture to move it. Press R to turn it. Drag the background to look around.'}</p>
      </main>
      <Panel />
    </div>
  )
}
