import { useCallback, useEffect, useState } from 'react'
import { STARTER } from '../data/starterDesign'
import { useStore, type Design } from '../store'
import { get } from './api'
import { startJob } from './jobs'
import { go } from './route'

export interface SavedDesign { design: Design; budget: number; city: string }
export interface Version { id: string; label: string; created_at: string }
/** The versions are sorted, the newest first. `latest` is what the newest one holds. Without a home it is of the sample flat. */
export interface Project { id: string; name: string; home_id: string | null; share_code: string | null; versions: Version[]; latest: SavedDesign }

export const when = (time: string) => new Date(time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export async function listProjects(): Promise<Project[]> {
  const found = await get<Project[]>('/api/projects')
  const { project, set } = useStore.getState()
  if (project && !found.some((p) => p.id === project.id)) set({ project: null }) // deleted in another browser
  return found
}

/** What `load` gets from the backend; null until it is there. `load` has to stay the same function. */
export function useLoaded<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState('')
  const reload = useCallback(() => load().then((found) => { setData(found); setError('') }, (e: Error) => setError(e.message)), [load])
  useEffect(() => { void reload() }, [reload])
  return { data, error, reload }
}

/** The projects of the user who is logged in. */
export function useProjects() {
  const { data: projects, error } = useLoaded(listProjects)
  return { projects, error }
}

/** Puts a saved design in the 3D editor. Undo brings the furniture from before back. */
export function openDesign({ id, name }: Project, saved: SavedDesign) {
  const { edit, select, set } = useStore.getState()
  select(null)
  edit(() => saved.design)
  set({ budget: saved.budget, city: saved.city, project: { id, name }, view: 'flat' })
  go('/design')
}

/** Puts a design that is not saved yet in the 3D editor. */
export function startDesign(design: Design) {
  const { edit, select, set } = useStore.getState()
  select(null)
  edit(() => design)
  set({ project: null, view: 'flat' })
  go('/design')
}
export const startNewDesign = () => startDesign(STARTER)

/** Asks the AI to furnish this flat, and opens the 3D editor, which follows the request. */
export async function furnish(brief: string, flat: Design) {
  const { budget, city } = useStore.getState()
  await startJob('design', { brief: brief.trim(), budget: Math.round(budget), city, project_id: null, rooms: flat.rooms }, flat)
  startDesign(flat)
}
