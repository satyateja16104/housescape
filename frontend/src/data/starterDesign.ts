// The flat as a new visitor sees it. Outside the living room, backend/app/placement_solver.py chose the positions.
import type { ItemType } from './catalogue'

type StarterItem = [room: string, type: ItemType, color: number, x: number, z: number, rot: number]
export const STARTER_ITEMS: StarterItem[] = [
  ['living', 'sofa', 0, 0.425, 2.05, 90],
  ['living', 'armchair', 1, 1.9, 0.65, 0],
  ['living', 'coffeeTable', 0, 1.6, 2.15, 90],
  ['living', 'tvUnit', 0, 3.8, 1.5, 270],
  ['living', 'bookshelf', 0, 2.35, 4.25, 180],
  ['living', 'rug', 0, 1.65, 2.1, 90],
  ['living', 'lamp', 0, 0.25, 0.6, 0],
  ['living', 'plant', 0, 3.7, 0.35, 0],
  ['living', 'curtains', 0, 1.9, 0.08, 0],
  ['dining', 'diningSet', 0, 2.0, 1.55, 270],
  ['dining', 'curtains', 0, 3.92, 1.3, 270],
  ['dining', 'plant', 1, 2.0, 2.4, 0],
  ['kitchen', 'kitchenCounter', 1, 1.5, 1.9, 180],
  ['kitchen', 'kitchenStorage', 1, 1.8, 0.3, 0],
  ['bedroom1', 'doubleBed', 3, 1.25, 2.975, 180],
  ['bedroom1', 'bedsideTable', 0, 0.225, 3.8, 180],
  ['bedroom1', 'bedsideTable', 0, 2.275, 3.8, 180],
  ['bedroom1', 'wardrobe', 0, 1.06, 0.3, 0],
  ['bedroom1', 'rug', 0, 1.25, 1.95, 180],
  ['bedroom1', 'curtains', 0, 0.08, 1.8, 90],
  ['bedroom1', 'lamp', 0, 0.19, 3.29, 0],
  ['bedroom2', 'singleBed', 2, 1.11, 2.675, 180],
  ['bedroom2', 'bedsideTable', 2, 0.385, 3.5, 180],
  ['bedroom2', 'wardrobe', 2, 3.1, 2.55, 270],
  ['bedroom2', 'desk', 2, 1.16, 0.525, 0],
  ['bedroom2', 'curtains', 3, 0.08, 2.1, 90],
  ['bedroom2', 'rug', 3, 1.11, 1.65, 180],
]
