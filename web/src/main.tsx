import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { AuthProvider } from './auth/AuthProvider.tsx'
import { I18nProvider } from './i18n/I18nProvider.tsx'
import './styles/app.css'
import './styles/extra.css'
import './styles/mobile.css'
import './styles/effects.css'
import './styles/hub.css'
import './styles/scenes.css'
import './styles/foundry.css'
import './styles/game-layout.css'
import './styles/juice.css'
import './styles/v2.css'
import './styles/cosmos.css'
import './styles/ship.css'
import './styles/shop.css'
import './styles/offers.css'
import './styles/course.css'
import { initMusic } from './game/music'
import { captureInvite } from './hub/invite'
import { captureAttribution } from './analytics'
import { initEvents } from './events'

initMusic()
captureAttribution()
captureInvite()
initEvents()

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
)
