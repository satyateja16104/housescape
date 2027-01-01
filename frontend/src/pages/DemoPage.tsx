import { PageLink } from '../ui/PageLink'
import { RoomTools } from '../ui/RoomTools'
import { Workspace } from '../ui/Workspace'

/** The home page for visitors: a sample home to play with. What needs the AI or an account comes after the login. */
export default function DemoPage() {
  return (
    <Workspace title="Sample home" subtitle={<PageLink to="/design" className="generate">Generate your own</PageLink>}>
      <section>
        <h2>Play with this home</h2>
        <p>Drag the furniture, change its colours, add what is missing, then choose “Walk inside”. It is a demo, so nothing is saved.</p>
      </section>
      <RoomTools />
      <section className="invite">
        <h2>Now make it your home</h2>
        <p>Describe how you live and the AI furnishes a home for you. Then change it by chat, save it, share it and get a price estimate for the interior work.</p>
        <PageLink to="/design" className="button accept">Generate your own 3D home</PageLink>
      </section>
    </Workspace>
  )
}
