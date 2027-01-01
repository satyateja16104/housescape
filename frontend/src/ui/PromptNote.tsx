import { inr } from '../lib/cost'
import { useStore } from '../store'

/** What to know before sending a description to the AI. */
export function PromptNote() {
  const budget = useStore((s) => s.budget)
  return <>The AI stays within a furniture budget of {inr(budget)}, which you can change in the 3D editor. Google may use this text to improve its products, so leave out names and addresses.</>
}
