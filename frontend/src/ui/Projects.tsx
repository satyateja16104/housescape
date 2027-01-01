import { useEffect, useState } from 'react'
import { get, post, put, remove } from '../lib/api'
import { flatPrice, inr } from '../lib/cost'
import { useLogin } from '../lib/login'
import { useStore, type Design } from '../store'
import { NeedsLogin } from './Login'
import { ShareLink } from './ShareLink'

interface Version { id: string; label: string; created_at: string }
interface Project { id: string; name: string; share_code: string | null; versions: Version[] }

const when = (time: string) => new Date(time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

const list = () => get<Project[]>('/api/projects')

function SavedDesigns() {
  const open = useStore((s) => s.project), { set, edit, select } = useStore.getState()
  const [projects, setProjects] = useState<Project[] | null>(null), [text, setText] = useState('')
  const [shown, setShown] = useState<string | null>(open?.id ?? null)
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')

  useEffect(() => { // also after a brief was saved
    list().then((found) => {
      setProjects(found)
      if (open && !found.some((p) => p.id === open.id)) useStore.getState().set({ project: null }) // deleted in another browser
    }, (e: Error) => setError(e.message))
  }, [open])

  const run = async (action: () => Promise<string>) => {
    setBusy(true); setError(''); setMessage('')
    try {
      setMessage(await action())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const save = () => run(async () => {
    const { design, budget, city } = useStore.getState(), total = inr(flatPrice(design.items, city)), typed = text.trim()
    const version = { design, budget: Math.round(budget), city, label: open && typed ? `${typed}, ${total}` : total }
    const project = await post<{ id: string; name: string }>(open ? `/api/projects/${open.id}/versions` : '/api/projects', open ? version : { ...version, name: typed })
    set({ project }) // a new object, so the list is read again
    setShown(project.id)
    setText('')
    return 'Saved.'
  })

  const restore = (project: Project, version: Version) => run(async () => {
    const saved = await get<{ design: Design; budget: number; city: string }>(`/api/versions/${version.id}`)
    select(null)
    edit(() => saved.design) // one undo step brings the design on screen back
    set({ budget: saved.budget, city: saved.city, project: { id: project.id, name: project.name } })
    return `Opened ${project.name}, ${when(version.created_at)}. Undo brings the furniture from before back.`
  })

  const deleteProject = (project: Project) => {
    if (!window.confirm(`Delete ${project.name} and its saved versions? This cannot be undone.`)) return
    void run(async () => {
      await remove(`/api/projects/${project.id}`)
      if (open?.id === project.id) set({ project: null })
      setProjects(await list())
      return `${project.name} is deleted. The design on screen stays.`
    })
  }

  const turnLinkOn = (project: Project) => run(async () => {
    await put(`/api/projects/${project.id}/share`)
    setProjects(await list())
    return ''
  })
  const turnLinkOff = (project: Project) => run(async () => {
    await remove(`/api/projects/${project.id}/share`)
    setProjects(await list())
    return `The link to ${project.name} does not work any more.`
  })

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        <label>{open ? `Note for this version of ${open.name} (optional)` : 'Name of the project'}
          <input id="save-as" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} placeholder={open ? 'Cheaper kitchen' : 'Our first home'} />
        </label>
        <button className="primary" disabled={busy || (!open && !text.trim())}>{busy ? 'One moment…' : open ? 'Save version' : 'Save'}</button>
      </form>
      {open && <button className="link" onClick={() => { set({ project: null }); setText('') }}>Save as a new project instead</button>}
      <div aria-live="polite">
        {error && <p className="issue">{error}</p>}
        {message && <p className="note">{message}</p>}
      </div>
      <ul className="items">
        {projects?.map((p) => (
          <li key={p.id} className={shown === p.id ? 'open' : ''}>
            <button className="row" aria-expanded={shown === p.id} onClick={() => setShown(shown === p.id ? null : p.id)}>
              <span>{p.name}<small>{p.versions.length === 1 ? '1 version' : `${p.versions.length} versions`}, last saved {when(p.versions[0].created_at)}</small></span>
            </button>
            {shown === p.id && <div className="editor">
              <ul>{p.versions.map((v) => (
                <li key={v.id} className="row"><span>{v.label}<small>{when(v.created_at)}</small></span><button disabled={busy} onClick={() => void restore(p, v)}>Open</button></li>
              ))}</ul>
              <ShareLink key={p.share_code} code={p.share_code} busy={busy} onTurnOn={() => void turnLinkOn(p)} onTurnOff={() => void turnLinkOff(p)} />
              <div className="actions"><button className="danger" disabled={busy} onClick={() => deleteProject(p)}>Delete project</button></div>
            </div>}
          </li>
        ))}
      </ul>
    </>
  )
}

export function Projects() {
  const email = useLogin((s) => s.email)
  return (
    <section>
      <h2>My designs</h2>
      <NeedsLogin to="save designs"><SavedDesigns key={email} /></NeedsLogin>
    </section>
  )
}
