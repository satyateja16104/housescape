import { useState } from 'react'
import { useAction } from '../lib/action'
import { useJob } from '../lib/jobs'
import { usePlanDraft, type ReadPlan } from '../lib/planDraft'
import { preparePicture } from '../lib/planPicture'
import { go } from '../lib/route'
import { PageLink } from './PageLink'

/** Choose a picture of a floor plan. When the AI has read it, the page to correct it opens. */
export function UploadPlan() {
  const hasDraft = usePlanDraft((s) => s.draft !== null), { setNext, start } = usePlanDraft.getState()
  const [nothing, setNothing] = useState(false), preparing = useAction()
  const { busy, error, progress, run } = useJob<ReadPlan, null>('plan', (plan, _, settle) => {
    settle()
    if (!plan.rooms.length) {
      setNext(null)
      return setNothing(true)
    }
    start(plan)
    go('/plan')
  })
  const upload = (file: File) => preparing.run(async () => {
    setNothing(false)
    const picture = await preparePicture(file)
    setNext(picture)
    void run({ picture: picture.slice(picture.indexOf(',') + 1) }, null)
    return ''
  })
  const waiting = busy || preparing.busy
  return (
    <div className="upload">
      <div className="actions">
        <label className={`button ${waiting ? 'off' : 'accept'}`}>
          {waiting ? 'Reading your plan…' : 'Upload your floor plan'}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={waiting} onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = '' // so that the same file can be chosen again
            if (file) void upload(file)
          }} />
        </label>
        {hasDraft && !waiting && <PageLink to="/plan" className="button">Go on checking your plan</PageLink>}
      </div>
      <div aria-live="polite">
        {busy && <p className="progress">{progress}</p>}
        {(error || preparing.error) && <p className="issue">{error || preparing.error}</p>}
        {nothing && <p className="issue">No floor plan was found in this picture. Use a clear picture of one home, seen from above.</p>}
      </div>
      <p className="note">A clear JPG or PNG with the sizes of the rooms works best. You check the result before it is used. Google reads the picture and may use it to improve its products, so cut off names and addresses.</p>
    </div>
  )
}
