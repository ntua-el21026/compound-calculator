import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import './styles.css'
import { read } from './state'
import { initialState } from './library'
import { languageKey, detectLanguage, activate } from './locale'
import { App } from './App'
import './glass.css'
import './platform.css'
import './international.css'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      document.documentElement.dataset.offline = 'unavailable'
    })
  })
}
async function boot() {
  const next = detectLanguage(read(languageKey), navigator.languages)
  try {
    await activate(next)
  } catch {
    await activate('en')
  }
  const start = initialState()
  document.documentElement.dataset.theme = start.theme
  createRoot(document.getElementById('root')!).render(<App start={start} />)
}
void boot()
