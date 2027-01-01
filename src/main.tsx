import '@fontsource/cairo/arabic-400.css'
import '@fontsource/cairo/arabic-600.css'
import '@fontsource/cairo/arabic-700.css'
import '@fontsource/cairo/latin-400.css'
import '@fontsource/cairo/latin-600.css'
import '@fontsource/cairo/latin-700.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { demo } from './api'

// GitHub Pages can't send the header that forbids framing, so the real site refuses to work inside another page:
// otherwise a hostile page could show it invisibly and steer the owner's clicks.
// If we are inside another page, take over the whole window; either way never render inside a frame.
const framed = window.top !== window.self
if (framed && !demo) {
  try { window.top!.location.replace(window.location.href) } catch { /* cross-origin: stay blank */ }
}
if (demo || !framed) createRoot(document.getElementById('root')!).render(<App />)
