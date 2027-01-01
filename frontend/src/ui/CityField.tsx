import { KNOWN_CITIES } from '../lib/cost'

export function CityField({ value, onChange }: { value: string; onChange: (city: string) => void }) {
  return (
    <label>City
      <input id="city" list="cities" maxLength={60} value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id="cities">{KNOWN_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
    </label>
  )
}
