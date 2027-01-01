import { useStore } from '../store'
import { Brief } from '../ui/Brief'
import { Chat } from '../ui/Chat'
import { FurnitureBudget } from '../ui/FurnitureBudget'
import { RoomTools } from '../ui/RoomTools'
import { SaveDesign } from '../ui/SaveDesign'
import { Workspace } from '../ui/Workspace'

export default function DesignPage() {
  const name = useStore((s) => s.project?.name ?? 'New design')
  return (
    <Workspace title={name}>
      <Brief />
      <Chat />
      <RoomTools />
      <SaveDesign />
      <FurnitureBudget />
    </Workspace>
  )
}
