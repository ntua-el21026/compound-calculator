import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import './styles.css'
import { read } from './state'
import { initialState } from './library'
import { languageKey } from './locale'
import { App } from './App'
import './glass.css'
import './platform.css'

document.documentElement.lang = read(languageKey) === 'el' ? 'el' : 'en'
const start = initialState()
document.documentElement.dataset.theme = start.theme
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      document.documentElement.dataset.offline = 'unavailable'
    })
  })
}
createRoot(document.getElementById('root')!).render(<App start={start} />)
