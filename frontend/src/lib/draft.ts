import { useState } from 'react'

/** Text that is still there after leaving the page to log in. Gone when the tab is closed. */
export function useDraft(name: string) {
  const [text, setText] = useState(() => sessionStorage.getItem(name) ?? '')
  return [text, (value: string) => { sessionStorage.setItem(name, value); setText(value) }] as const
}
