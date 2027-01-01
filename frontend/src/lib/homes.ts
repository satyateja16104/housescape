import type { RoomPlan } from '../data/flat'
import { get } from './api'
import type { Project } from './projects'

/** A floor plan that the user has saved. */
export interface Home { id: string; name: string; rooms: RoomPlan[] }

export const listHomes = () => get<Home[]>('/api/homes')

/** The designs of each home. Those of the sample flat come last, and only if there are any. */
export function groupByHome(homes: Home[], projects: Project[]): { home: Home | null; projects: Project[] }[] {
  const of = (id: string | null) => projects.filter((p) => p.home_id === id)
  const sample = of(null)
  return [...homes.map((home) => ({ home, projects: of(home.id) })), ...(sample.length ? [{ home: null, projects: sample }] : [])]
}
