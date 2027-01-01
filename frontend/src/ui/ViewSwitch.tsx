import { useStore, type View } from '../store'

const VIEWS: { id: View; name: string }[] = [{ id: 'flat', name: 'Whole flat' }, { id: 'room', name: 'One room' }, { id: 'walk', name: 'Walk inside' }]

export function ViewSwitch() {
  const view = useStore((s) => s.view)
  return (
    <div className="segments" role="group" aria-label="View">
      {VIEWS.map((v) => <button key={v.id} aria-pressed={view === v.id} onClick={() => useStore.getState().set({ view: v.id })}>{v.name}</button>)}
    </div>
  )
}
