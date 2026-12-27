import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/markdownPreview.css'
import './styles/index.css'
import App from './App'
import { removeSavedKeys } from './lib/ai/credentials'
import { readStored, storageKeys } from './lib/storage'

// Apply the saved theme before the first paint on every route; Workspace keeps it in sync afterwards.
const theme = readStored(storageKeys.theme)
document.documentElement.dataset.theme = theme === 'dark' || theme === 'sepia' ? theme : 'light'

removeSavedKeys()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
