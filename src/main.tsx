import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { FournisseurSession } from './lib/session.tsx'
import '@fontsource/big-shoulders-display/700'
import '@fontsource/big-shoulders-display/800'
import '@fontsource/atkinson-hyperlegible-next/400'
import '@fontsource/atkinson-hyperlegible-next/700'
import './styles.css'

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <FournisseurSession>
      <App />
    </FournisseurSession>
  </StrictMode>,
)
