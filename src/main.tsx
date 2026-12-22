import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import './styles/fonts.css'
import './index.css'
import './styles/dc.css'
import App from './App'
import AppErrorBoundary from './components/AppErrorBoundary'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { watchForCrashes } from './lib/crashes'

watchForCrashes()

// a game page arrives with its text already in it, so keep that on screen until the app can draw the same page
const pageReady = document.getElementById('served-game') ? import('./pages/GamePage').catch(() => {}) : Promise.resolve()

void pageReady.then(() => ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <AuthProvider>
          <ThemeProvider>
            <AppErrorBoundary>
              <App />
            </AppErrorBoundary>
          </ThemeProvider>
        </AuthProvider>
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>
))
