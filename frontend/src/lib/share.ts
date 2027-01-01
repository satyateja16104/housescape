// The code is after the #, so that the browser does not send it to the host or to other sites.
const codeIn = (hash: string) => /^#view=([\w-]+)$/.exec(hash)?.[1] ?? null

/** Set when this page was opened with a view-only link. Nothing can be changed or stored then. */
export const SHARED_CODE = codeIn(globalThis.location?.hash ?? '')
export const shareLink = (code: string) => `${window.location.origin}/#view=${code}`

/** A link opened in a tab that already shows the app only changes the part after the #. */
export const reloadForLinks = () => window.addEventListener('hashchange', () => {
  if (codeIn(window.location.hash) !== SHARED_CODE) window.location.reload()
})
