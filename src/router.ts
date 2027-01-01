import { useSyncExternalStore } from 'react'

// The address after # never reaches the web server, so every screen works on GitHub Pages
// (which has no rewrite rules) and in a file opened from disk.
export const href = (path: string) => `#${path}`
export const go = (path: string) => {
  location.hash = path
  window.scrollTo(0, 0)
}
export const usePath = () =>
  useSyncExternalStore(
    (l) => {
      window.addEventListener('hashchange', l)
      return () => window.removeEventListener('hashchange', l)
    },
    () => (location.hash.startsWith('#/') ? location.hash.slice(1) : '/'),
  )
