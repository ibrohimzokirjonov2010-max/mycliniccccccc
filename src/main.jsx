import '@/safeLocalStorage'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import RootErrorBoundary from '@/components/layout/RootErrorBoundary'
import '@/index.css'
import { bootstrapTelegramBotConfig } from '@/lib/telegramBotConfig'
import { listenForAppUpdates } from '@/lib/swUpdate'
import { installPreloadErrorReload } from '@/lib/chunkReload'

bootstrapTelegramBotConfig()
listenForAppUpdates()
installPreloadErrorReload()

ReactDOM.createRoot(document.getElementById('root')).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
)
