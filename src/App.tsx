import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { EncontroPage } from './features/agenda/EncontroPage'
import { ForaDaBanda, Login, RedefinirSenha } from './features/auth/Login'
import { AjustesPage } from './features/config/AjustesPage'
import { CapturaPage } from './features/conteudo/CapturaRapida'
import { ConteudoPage } from './features/conteudo/ConteudoPage'
import { ConteudoDetalhePage } from './features/conteudo/ConteudoDetalhePage'
import { EstrategiaPage } from './features/estrategia/EstrategiaPage'
import { GaleriaPage } from './features/galerias/GaleriaPage'
import { GaleriasPage } from './features/galerias/GaleriasPage'
import { DemandaDetalhePage } from './features/demandas/DemandaDetalhePage'
import { DemandasPage } from './features/demandas/DemandasPage'
import { InicioPage } from './features/inicio/InicioPage'
import { AuthProvider, useAuth } from './lib/auth'
import { useEuMembro } from './lib/dados'

// O calendário é pesado: carrega só quando abre a Agenda
const AgendaPage = lazy(() => import('./features/agenda/AgendaPage').then((m) => ({ default: m.AgendaPage })))
// Galeria aberta por link público: sem login, carrega só quando alguém abre
const GaleriaPublicaPage = lazy(() => import('./features/galerias/GaleriaPublicaPage'))

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: true } } })

function Portao() {
  const { sessao, carregando, recuperando } = useAuth()
  if (carregando) return <Carregando />
  // Link de "esqueci a senha": pede a senha nova antes de qualquer outra tela
  if (recuperando && sessao) return <RedefinirSenha />
  if (!sessao) return <Login />
  return <SoMembros />
}

function SoMembros() {
  const { eu, carregando } = useEuMembro()
  if (carregando) return <Carregando />
  if (!eu) return <ForaDaBanda />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<InicioPage />} />
        <Route path="agenda" element={<Suspense fallback={null}><AgendaPage /></Suspense>} />
        <Route path="agenda/:id" element={<EncontroPage />} />
        <Route path="demandas" element={<DemandasPage />} />
        <Route path="demandas/:id" element={<DemandaDetalhePage />} />
        <Route path="conteudo" element={<ConteudoPage />} />
        <Route path="conteudo/:id" element={<ConteudoDetalhePage />} />
        <Route path="galerias" element={<GaleriasPage />} />
        <Route path="galerias/:id" element={<GaleriaPage />} />
        <Route path="estrategia" element={<EstrategiaPage />} />
        <Route path="estrategia/:aba" element={<EstrategiaPage />} />
        <Route path="captura" element={<CapturaPage />} />
        <Route path="ajustes" element={<AjustesPage />} />
        <Route path="*" element={<InicioPage />} />
      </Route>
    </Routes>
  )
}

function Carregando() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <img src="/brand/logo-03.svg" alt="Carregando" className="h-20 w-20 animate-pulse" />
    </div>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* link público da galeria: fica antes do login */}
            <Route path="g/:token" element={<Suspense fallback={<Carregando />}><GaleriaPublicaPage /></Suspense>} />
            <Route path="*" element={<Portao />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
