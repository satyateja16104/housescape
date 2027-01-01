import { PRICES_CHECKED } from '../data/catalogue'

const date = new Date(PRICES_CHECKED).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

/** Where the furniture prices come from, next to every total. */
export function PriceNote() {
  return <>Shop prices of similar furniture, read on {date}. Wardrobes and kitchen cabinets are guide prices without GST. An estimate, not a quote.</>
}
