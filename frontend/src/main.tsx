import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { reloadForLinks, SHARED_CODE } from './lib/share'
import { SharedApp } from './SharedApp'

reloadForLinks()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {SHARED_CODE ? <SharedApp code={SHARED_CODE} /> : <App />}
  </StrictMode>,
)
