import type { ReactNode } from 'react'
import { when, type Project } from '../lib/projects'
import { PlanDrawing } from './PlanDrawing'

/** A saved design. Clicking it does what `onPick` says; `children` go below it. */
export function DesignCard({ project, picked, onPick, children }: { project: Project; picked?: boolean; onPick: () => void; children?: ReactNode }) {
  return (
    <li className="card">
      <button className="pick" aria-pressed={picked} onClick={onPick}>
        <PlanDrawing design={project.latest.design} label="" />
        <span><b>{project.name}</b><small>Saved {when(project.versions[0].created_at)}</small></span>
      </button>
      {children}
    </li>
  )
}
