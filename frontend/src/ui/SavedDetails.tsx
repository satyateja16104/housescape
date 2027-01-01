import { get, put, remove } from '../lib/api'
import { useAction } from '../lib/action'
import { openDesign, when, type Project, type SavedDesign, type Version } from '../lib/projects'
import { useStore } from '../store'
import { ShareLink } from './ShareLink'

/** What can be done with a saved design: open an older version, share it, delete it. */
export function SavedDetails({ project, onChange }: { project: Project; onChange: () => Promise<void> }) {
  const { busy, message, error, run } = useAction()
  const path = `/api/projects/${project.id}`

  const open = (version: Version) => run(async () => {
    openDesign(project, await get<SavedDesign>(`/api/versions/${version.id}`))
    return ''
  })
  const turnLinkOn = () => run(async () => { await put(`${path}/share`); await onChange(); return '' })
  const turnLinkOff = () => run(async () => { await remove(`${path}/share`); await onChange(); return 'The link does not work any more.' })
  const deleteProject = () => {
    if (!window.confirm(`Delete ${project.name} and its saved versions? This cannot be undone.`)) return
    void run(async () => {
      await remove(path)
      const { project: shown, set } = useStore.getState()
      if (shown?.id === project.id) set({ project: null })
      await onChange()
      return ''
    })
  }

  return (
    <details>
      <summary>Versions and sharing</summary>
      <ul className="items">{project.versions.map((v) => (
        <li key={v.id} className="row"><span>{v.label}<small>{when(v.created_at)}</small></span><button disabled={busy} onClick={() => void open(v)}>Open</button></li>
      ))}</ul>
      <ShareLink key={project.share_code} code={project.share_code} busy={busy} onTurnOn={() => void turnLinkOn()} onTurnOff={() => void turnLinkOff()} />
      <div className="actions"><button className="danger" disabled={busy} onClick={deleteProject}>Delete design</button></div>
      <div aria-live="polite">
        {error && <p className="issue">{error}</p>}
        {message && <p className="note">{message}</p>}
      </div>
    </details>
  )
}
