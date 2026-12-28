import type { ReactNode } from 'react'
import { CATALOGUE, type ItemType } from '../data/catalogue'
import { bedroomModels } from './BedroomModels'
import { kitchenDiningModels } from './KitchenDiningModels'
import { livingModels } from './LivingModels'
import type { Look } from './ModelParts'

const models: Record<ItemType, (look: Look) => ReactNode> = { ...livingModels, ...bedroomModels, ...kitchenDiningModels }

export function Model({ type, ...look }: Look & { type: ItemType }) {
  return models[type](look)
}

/** An invisible box round the item, so thin legs and leaves are easy to click. */
export function HitBox({ type }: { type: ItemType }) {
  const [w, d, h] = CATALOGUE[type].size
  return (
    <mesh position={[0, h / 2, 0]}>
      <boxGeometry args={[w, h, d]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  )
}
