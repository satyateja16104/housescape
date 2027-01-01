import { useState } from 'react'

/** When the user signs out. Nothing else of this site is in the storage of the tab. */
export const forgetDrafts = () => sessionStorage.clear()

/** Text that is still there after leaving the page to log in. Gone when the tab is closed. */
export function useDraft(name: string) {
  const [text, setText] = useState(() => sessionStorage.getItem(name) ?? '')
  return [text, (value: string) => { sessionStorage.setItem(name, value); setText(value) }] as const
}
