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
if (demo || window.top === window.self) createRoot(document.getElementById('root')!).render(<App />)
