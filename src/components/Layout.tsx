import clsx from 'clsx'
import { CalendarDays, Clapperboard, Compass, Home, Images, ListChecks, Plus, Settings } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useRealtime } from '../lib/dados'
import { CapturaRapida } from '../features/conteudo/CapturaRapida'

const NAV = [
  { para: '/', rotulo: 'Início', Icone: Home },
  { para: '/agenda', rotulo: 'Agenda', Icone: CalendarDays },
  { para: '/demandas', rotulo: 'Demandas', Icone: ListChecks },
  { para: '/conteudo', rotulo: 'Conteúdo', Icone: Clapperboard },
  { para: '/galerias', rotulo: 'Galerias', Icone: Images },
  { para: '/estrategia', rotulo: 'Estratégia', Icone: Compass },
]

export function Layout() {
  useRealtime()
  const [capturando, setCapturando] = useState(false)

  return (
    <div className="min-h-dvh sm:flex">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col justify-between border-r border-white/5 px-4 py-6 sm:flex">
        <div className="flex flex-col gap-8">
          <div className="flex items-center gap-2 px-2">
            <img src="/brand/logo-03.svg" alt="" className="-my-3 h-12 w-12" />
            <div className="leading-tight">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em]">MI Content</div>
              <div className="rotulo !text-[9px]">Manager</div>
            </div>
          </div>
          <nav className="flex flex-col gap-1">
            {NAV.map(({ para, rotulo, Icone }) => (
              <NavLink
                key={para}
                to={para}
                end={para === '/'}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 rounded-full px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition',
                    isActive ? 'bg-diagnostico text-funeral' : 'text-cinza-claro hover:text-diagnostico',
                  )
                }
              >
                <Icone size={16} /> {rotulo}
              </NavLink>
            ))}
          </nav>
          <button onClick={() => setCapturando(true)} className="mx-1 flex items-center gap-2 rounded-full border border-white/15 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-diagnostico hover:bg-white/5">
            <Plus size={16} /> Nova ideia
          </button>
        </div>
        <NavLink to="/ajustes" className="flex items-center gap-3 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-cinza-claro hover:text-diagnostico">
          <Settings size={16} /> Ajustes
        </NavLink>
      </aside>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-[calc(9.5rem+env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8 sm:pb-10 sm:pt-8">
        <Outlet />
      </main>

      {/* Botão de captura (celular) */}
      <button
        onClick={() => setCapturando(true)}
        aria-label="Nova ideia"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-diagnostico text-funeral shadow-xl shadow-black/50 sm:hidden"
      >
        <Plus size={24} />
      </button>

      {/* Tab bar (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-white/5 bg-funeral/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
        {/* Ajustes saiu da barra (virou a engrenagem no cabeçalho); 6 menus: letra e espaçamento menores pra caber em 390px */}
        {NAV.map(({ para, rotulo, Icone }) => (
          <NavLink
            key={para}
            to={para}
            end={para === '/'}
            className={({ isActive }) =>
              clsx('flex min-w-0 flex-col items-center gap-1 py-2.5 text-[8.5px] font-semibold uppercase tracking-[0.04em]', isActive ? 'text-diagnostico' : 'text-cinza-escuro')
            }
          >
            <Icone size={20} />
            {rotulo}
          </NavLink>
        ))}
      </nav>

      <CapturaRapida aberto={capturando} aoFechar={() => setCapturando(false)} />
    </div>
  )
}

/** Cabeçalho padrão das páginas: título com letras misturadas + ações à direita. */
export function Cabecalho({ titulo, subtitulo, acoes }: { titulo: React.ReactNode; subtitulo?: string; acoes?: React.ReactNode }) {
  const naAjustes = useLocation().pathname.startsWith('/ajustes')
  return (
    <header className="relative mb-6 flex flex-wrap items-end justify-between gap-4">
      {/* título com a largura natural: no celular, as ações descem pra linha de baixo (não ficam por cima) */}
      <div className="flex flex-col gap-2">
        {subtitulo && <span className="rotulo pr-10 sm:pr-0">{subtitulo}</span>}
        {titulo}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      {/* celular: Ajustes fica num canto fixo (a barra de baixo tem os 5 menus principais) */}
      {!naAjustes && (
        <NavLink to="/ajustes" aria-label="Ajustes" className="absolute -right-1 -top-1.5 rounded-full p-1.5 text-cinza-claro hover:text-diagnostico sm:hidden">
          <Settings size={18} />
        </NavLink>
      )}
    </header>
  )
}
