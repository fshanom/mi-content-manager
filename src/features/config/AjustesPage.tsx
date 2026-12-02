import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Cabecalho } from '../../components/Layout'
import { TITULOS, TituloMisturado } from '../../components/TituloMisturado'
import { Avatar, Botao, Campo } from '../../components/ui'
import { useEuMembro, useIcsToken } from '../../lib/dados'
import { supabase } from '../../lib/supabase'
import { FormNovaSenha } from '../auth/Login'
import { useQueryClient } from '@tanstack/react-query'

const CORES = ['#E8E3D1', '#A9A69D', '#6F6C64', '#5D7093', '#1F3358']

export function AjustesPage() {
  const { eu, membros } = useEuMembro()
  const { data: token } = useIcsToken()
  const qc = useQueryClient()
  const [copiado, setCopiado] = useState(false)
  const [apelido, setApelido] = useState(eu?.apelido ?? '')

  const feed = token ? `${window.location.origin}/api/agenda.ics?token=${token}` : ''

  const atualizarPerfil = async (dados: { apelido?: string; cor?: string }) => {
    if (!eu) return
    await supabase.from('membros').update(dados).eq('id', eu.id)
    qc.invalidateQueries({ queryKey: ['membros'] })
  }

  return (
    <>
      <Cabecalho subtitulo="Perfil e calendário" titulo={<TituloMisturado {...TITULOS.config} className="text-5xl sm:text-6xl" />} />

      <div className="grid max-w-3xl gap-6">
        <section className="card flex flex-col gap-4 p-5">
          <h2 className="rotulo">Você</h2>
          <div className="flex items-center gap-3">
            <Avatar membro={eu} tamanho={40} />
            <div>
              <p>{eu?.nome}</p>
              <p className="text-sm text-cinza-claro">{eu?.email}</p>
            </div>
          </div>
          <Campo rotulo="Como te chamam">
            <input className="campo" value={apelido} onChange={(e) => setApelido(e.target.value)} onBlur={() => apelido !== eu?.apelido && atualizarPerfil({ apelido })} />
          </Campo>
          <Campo rotulo="Sua cor nos cards">
            <div className="flex gap-2">
              {CORES.map((c) => (
                <button
                  key={c}
                  onClick={() => atualizarPerfil({ cor: c })}
                  aria-label={c}
                  className="h-8 w-8 rounded-full border-2"
                  style={{ background: c, borderColor: eu?.cor?.toLowerCase() === c.toLowerCase() ? '#ffffff' : 'transparent' }}
                />
              ))}
            </div>
          </Campo>
        </section>

        <section className="card flex flex-col gap-3 p-5">
          <h2 className="rotulo">Senha</h2>
          <FormNovaSenha textoBotao="Trocar senha" />
        </section>

        <section className="card flex flex-col gap-3 p-5">
          <h2 className="rotulo">Agenda no celular</h2>
          <p className="text-sm text-cinza-claro">
            Assina esse link no Google Agenda (<em>Outras agendas → Do URL</em>) ou no Calendário do iPhone (<em>Ajustes → Calendário → Contas → Adicionar calendário assinado</em>). Os
            encontros aparecem lá sozinhos.
          </p>
          <div className="flex gap-2">
            <input readOnly value={feed} className="campo font-mono text-xs" onFocus={(e) => e.target.select()} />
            <Botao
              variante="secundario"
              disabled={!feed}
              onClick={async () => {
                await navigator.clipboard.writeText(feed)
                setCopiado(true)
                setTimeout(() => setCopiado(false), 2000)
              }}
            >
              {copiado ? <Check size={14} /> : <Copy size={14} />}
            </Botao>
          </div>
          <p className="text-xs text-cinza-escuro">Esse link é secreto: não posta em lugar nenhum.</p>
        </section>

        <section className="card flex flex-col gap-3 p-5">
          <h2 className="rotulo">A banda</h2>
          {membros.map((m) => (
            <div key={m.id} className="flex items-center gap-3">
              <Avatar membro={m} tamanho={28} />
              <span className="flex-1 text-sm">{m.nome}</span>
              <span className="text-xs text-cinza-escuro">{m.user_id ? 'já entrou' : 'ainda não entrou'}</span>
            </div>
          ))}
        </section>

        <Botao variante="secundario" className="justify-self-start" onClick={() => supabase.auth.signOut()}>
          Sair
        </Botao>
      </div>
    </>
  )
}
