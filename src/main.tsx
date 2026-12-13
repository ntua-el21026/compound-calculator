import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import './styles.css'
import { initialState } from './state'
import { App } from './App'
import './glass.css'

const start = initialState()
document.documentElement.dataset.theme = start.theme
createRoot(document.getElementById('root')!).render(<App start={start} />)
