import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Cabecalho } from '../../components/Layout'
import { TITULOS, TituloMisturado } from '../../components/TituloMisturado'
import { Avatar, Botao, Campo } from '../../components/ui'
import clsx from 'clsx'
import { REDES } from '../../lib/constantes'
import { formatarBytes } from '../../lib/imagens'
import { chamarPrevia, useEspacoUsado, useEuMembro, useGerarTokenCaptura, useIcsToken, useMetaPresenca, useMetas, useSalvarMeta, useSalvarMetaPresenca, useTokenCaptura } from '../../lib/dados'
import { IconePlataforma } from '../conteudo/Referencias'
import { supabase } from '../../lib/supabase'
import { FormNovaSenha } from '../auth/Login'
import { useQueryClient } from '@tanstack/react-query'

const CORES = ['#E8E3D1', '#A9A69D', '#6F6C64', '#5D7093', '#1F3358']

/** Busca as capas que faltam (referências e posts publicados), em lotes. */
function CapasReferencias() {
  const qc = useQueryClient()
  const [estado, setEstado] = useState<{ rodando: boolean; feitas: number; comCapa: number; restantes: number | null; semCapa: number | null; erro: string }>({
    rodando: false,
    feitas: 0,
    comCapa: 0,
    restantes: null,
    semCapa: null,
    erro: '',
  })
  type Lote = { processadas: number; ok: number; restantes: number; sem_capa: number }

  const rodar = async (resetar = false) => {
    setEstado({ rodando: true, feitas: 0, comCapa: 0, restantes: null, semCapa: null, erro: '' })
    try {
      if (resetar) await chamarPrevia({ resetar_falhas: true })
      let feitas = 0
      let comCapa = 0
      for (let i = 0; i < 200; i++) {
        const r = await chamarPrevia<Lote>({ lote: true })
        feitas += r.processadas
        comCapa += r.ok
        setEstado((x) => ({ ...x, feitas, comCapa, restantes: r.restantes, semCapa: r.sem_capa }))
        if (!r.restantes || !r.processadas) break
      }
    } catch (e) {
      setEstado((x) => ({ ...x, erro: e instanceof Error ? e.message : String(e) }))
    } finally {
      setEstado((x) => ({ ...x, rodando: false }))
      qc.invalidateQueries({ queryKey: ['conteudos'] })
    }
  }

  return (
    <section className="card flex flex-col gap-3 p-5">
      <h2 className="rotulo">Capas das referências</h2>
      <p className="text-sm text-cinza-claro">
        Busca a capa dos reels, TikToks e vídeos que já estão no app (referências e posts publicados) e guarda aqui, pra não sumir. As novas já chegam com capa.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Botao variante="secundario" disabled={estado.rodando} onClick={() => rodar()}>
          {estado.rodando ? 'Buscando…' : 'Atualizar miniaturas'}
        </Botao>
        {!estado.rodando && !!estado.semCapa && (
          <Botao variante="fantasma" onClick={() => rodar(true)}>
            Tentar de novo as que falharam
          </Botao>
        )}
      </div>
      <p role="status" aria-live="polite" className="text-xs text-cinza-claro">
        {estado.rodando && `${estado.feitas} feitas${estado.restantes ? `, faltam ${estado.restantes}` : ''}…`}
        {!estado.rodando && estado.restantes !== null && `Pronto: ${estado.comCapa} ganharam capa.${estado.semCapa ? ` ${estado.semCapa} sem capa (dá pra pôr um print nelas).` : ''}`}
      </p>
      {estado.erro && <p className="text-xs text-[#d8a59a]">Não deu: {estado.erro}</p>}
    </section>
  )
}

/** Quanto das imagens enviadas já ocupa do Storage (plano gratuito: 1 GB). */
function EspacoArquivos() {
  const { data: usado = 0, isSuccess } = useEspacoUsado()
  if (!isSuccess) return null
  const total = 1024 ** 3
  const pct = Math.min(100, (usado / total) * 100)
  return (
    <section className="card flex flex-col gap-2 p-5">
      <h2 className="rotulo">Imagens enviadas</h2>
      <p className="text-sm">
        {formatarBytes(usado)} <span className="text-cinza-claro">de 1 GB</span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
        <span className={clsx('block h-full', pct > 85 ? 'bg-[#d8a59a]' : 'bg-diagnostico')} style={{ width: `${Math.max(pct, usado ? 1 : 0)}%` }} />
      </div>
      <p className="text-xs text-cinza-escuro">São as imagens coladas ou arrastadas nos roteiros. Vídeo vai por link (Drive), não ocupa espaço aqui.</p>
    </section>
  )
}

/** Metas de posts por semana em cada rede (valem pra banda toda). */
function MetasConteudo() {
  const { data: metas = [] } = useMetas()
  const salvar = useSalvarMeta()
  const { data: dias = 7 } = useMetaPresenca()
  const salvarDias = useSalvarMetaPresenca()
  return (
    <section className="card flex flex-col gap-3 p-5">
      <h2 className="rotulo">Metas de posts</h2>
      <p className="text-sm text-cinza-claro">Vale pra banda toda e aparece no Cronograma e no Início.</p>

      <div className="flex flex-col gap-2 rounded-xl border border-white/10 p-3">
        <p className="text-sm">Presença: dias com post por semana</p>
        <p className="text-xs text-cinza-escuro">O dia conta se saiu pelo menos 1 post em qualquer rede, ou teve story. 7 = todo dia.</p>
        <div className="flex items-center gap-1" role="group" aria-label="Dias com post por semana">
          <Botao variante="secundario" aria-label="Menos dias" disabled={dias <= 0 || salvarDias.isPending} onClick={() => salvarDias.mutate(dias - 1)}>
            −
          </Botao>
          <span className="w-8 text-center text-lg font-bold" aria-live="polite">{dias}</span>
          <Botao variante="secundario" aria-label="Mais dias" disabled={dias >= 7 || salvarDias.isPending} onClick={() => salvarDias.mutate(dias + 1)}>
            +
          </Botao>
          <span className="ml-2 text-xs text-cinza-escuro">{dias === 7 ? 'todo dia' : 'de 7'}</span>
        </div>
      </div>

      <p className="text-sm text-cinza-claro">E por rede, quantos posts por semana:</p>
      <div className="flex flex-col gap-2">
        {REDES.map((r) => {
          const atual = metas.find((m) => m.rede === r.id)?.por_semana ?? 1
          return (
            <div key={r.id} className="flex items-center gap-3">
              <span className="flex w-28 items-center gap-2 text-sm">
                <IconePlataforma p={r.id} size={14} /> {r.rotulo}
              </span>
              <div className="flex items-center gap-1" role="group" aria-label={`Meta do ${r.rotulo}`}>
                <Botao variante="secundario" aria-label={`Menos no ${r.rotulo}`} disabled={atual <= 0 || salvar.isPending} onClick={() => salvar.mutate({ rede: r.id, por_semana: atual - 1 })}>
                  −
                </Botao>
                <span className="w-8 text-center text-lg font-bold" aria-live="polite">{atual}</span>
                <Botao variante="secundario" aria-label={`Mais no ${r.rotulo}`} disabled={atual >= 14 || salvar.isPending} onClick={() => salvar.mutate({ rede: r.id, por_semana: atual + 1 })}>
                  +
                </Botao>
              </div>
              <span className="text-xs text-cinza-escuro">por semana</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** Passo a passo do Atalho que manda uma ideia do Insta/TikTok pro app (iPhone não tem "compartilhar pro PWA"). */
function AtalhoIphone() {
  const { data: token } = useTokenCaptura()
  const gerar = useGerarTokenCaptura()
  const [copiado, setCopiado] = useState<'token' | 'url' | null>(null)
  const endereco = `${window.location.origin}/api/captura`

  const copiar = async (texto: string, qual: 'token' | 'url') => {
    await navigator.clipboard.writeText(texto)
    setCopiado(qual)
    setTimeout(() => setCopiado(null), 2000)
  }

  return (
    <section className="card flex flex-col gap-4 p-5">
      <h2 className="rotulo">iPhone: mandar ideia do Insta e do TikTok</h2>
      <p className="text-sm text-cinza-claro">
        No Android, o app já aparece no compartilhar. No iPhone, a gente usa um Atalho: ele pergunta título, formato e redes, e salva a ideia sem tirar você do Insta.
      </p>

      <Campo rotulo="Endereço">
        <div className="flex gap-2">
          <input readOnly value={endereco} className="campo font-mono text-xs" onFocus={(e) => e.target.select()} />
          <Botao variante="secundario" onClick={() => copiar(endereco, 'url')} aria-label="Copiar endereço">
            {copiado === 'url' ? <Check size={14} /> : <Copy size={14} />}
          </Botao>
        </div>
      </Campo>

      <Campo rotulo="Seu token">
        <div className="flex gap-2">
          <input readOnly value={token ?? ''} className="campo font-mono text-xs" onFocus={(e) => e.target.select()} />
          <Botao variante="secundario" disabled={!token} onClick={() => token && copiar(token, 'token')} aria-label="Copiar token">
            {copiado === 'token' ? <Check size={14} /> : <Copy size={14} />}
          </Botao>
        </div>
      </Campo>
      <p className="text-xs text-cinza-escuro">O token é só seu e as ideias saem no seu nome. Não posta em lugar nenhum.</p>

      <div className="flex flex-col gap-2 text-sm">
        <p className="rotulo">Montando o Atalho (app Atalhos)</p>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-cinza-claro">
          <li>
            No app Atalhos, toca em <strong>+</strong> e chama o atalho de <strong className="text-diagnostico">Mandar pra MI</strong>. Na barra de baixo, toca em <strong>ⓘ</strong> e confere se{' '}
            <em>Mostrar ao Compartilhar</em> está ligado. No topo aparece <em>Receber … de Compartilhamento</em>: escolhe <em>Qualquer Coisa</em>.
          </li>
          <li>
            <em>Obter URLs da Entrada</em>. Fica <em>Obter URLs de Entrada do Atalho</em>; não mexe.
          </li>
          <li>
            <em>Pedir Entrada</em> com a pergunta "Título? (vazio = título do vídeo)". Se deixar em branco, a gente usa o título do TikTok/YouTube ou "Ideia sem título".
          </li>
          <li>
            <em>Escolher da Lista</em> com: Vídeo curto, Vídeo longo, Carrossel, Foto, Story e Outro.
          </li>
          <li>
            <em>Escolher da Lista</em> com Instagram, TikTok e YouTube. Nas opções da ação, liga <em>Selecionar Vários</em> e <em>Selecionar Tudo</em>.
          </li>
          <li>
            <em>Obter Conteúdo da URL</em> com o endereço acima. Nas opções: método <strong>POST</strong>; cabeçalho <code>Authorization</code> valendo <code>Bearer</code>, um espaço e o seu token;
            corpo <strong>JSON</strong> com quatro campos de texto: <code>url</code> (passo 2), <code>titulo</code> (passo 3), <code>formato</code> (passo 4) e <code>redes</code> (passo 5). Pra
            preencher cada um, toca no valor → <em>Selecionar Variável</em> → toca no bloco do passo.
          </li>
          <li>
            <em>Mostrar Notificação</em> com "Ideia salva".
          </li>
        </ol>
        <p className="text-xs text-cinza-escuro">
          Depois é só compartilhar um Reel ou TikTok e tocar em "Mandar pra MI". Se o link não chegar pelo compartilhar, troca no passo 2 a <em>Entrada do Atalho</em> por{' '}
          <em>Área de Transferência</em> e usa o <em>Copiar link</em> do Insta antes de rodar o atalho.
        </p>
      </div>

      {/* 2º atalho: o vídeo em si, pra análise completa sem depender de baixar do Insta */}
      <details className="flex flex-col gap-2 text-sm">
        <summary className="rotulo cursor-pointer">Atalho de vídeo: análise completa (opcional)</summary>
        <p className="mt-2 text-cinza-claro">
          O agente analisa melhor com o vídeo. Pelo link, o Insta às vezes não deixa baixar. Com esse segundo atalho você manda o arquivo: no Reel, <em>Compartilhar → Baixar</em> (ou grava a tela),
          e no app Fotos, <em>Compartilhar → Vídeo pra MI</em>. Até 50 MB (um Reel de até 1 minuto costuma caber).
        </p>
        <ol className="mt-1 flex list-decimal flex-col gap-1.5 pl-5 text-cinza-claro">
          <li>
            Atalho novo chamado <strong className="text-diagnostico">Vídeo pra MI</strong>, com <em>Mostrar ao Compartilhar</em> ligado e <em>Receber Mídia de Compartilhamento</em>.
          </li>
          <li>
            <em>Obter Conteúdo da URL</em> com o endereço acima: método <strong>POST</strong>, o mesmo cabeçalho <code>Authorization</code> e corpo <strong>JSON</strong> com um campo de texto{' '}
            <code>acao</code> valendo <code>preparar_video</code>.
          </li>
          <li>
            <em>Obter Valor do Dicionário</em>: chave <code>upload_url</code>, do passo 2.
          </li>
          <li>
            <em>Obter Conteúdo da URL</em> com o valor do passo 3: método <strong>PUT</strong>, corpo <strong>Arquivo</strong> = <em>Entrada do Atalho</em>. É aqui que o vídeo sobe.
          </li>
          <li>
            <em>Obter Valor do Dicionário</em>: chave <code>caminho</code>, do passo 2 (toca no valor → <em>Selecionar Variável</em> → bloco do passo 2).
          </li>
          <li>
            <em>Pedir Entrada</em> "Link do post? (opcional)", com <em>Área de Transferência</em> como resposta padrão.
          </li>
          <li>
            <em>Obter Conteúdo da URL</em> com o endereço acima: <strong>POST</strong>, o cabeçalho <code>Authorization</code> e corpo <strong>JSON</strong> com <code>video</code> (passo 5) e{' '}
            <code>url</code> (passo 6). Se quiser, acrescenta <code>titulo</code>, <code>formato</code> e <code>redes</code> como no outro atalho.
          </li>
          <li>
            <em>Mostrar Notificação</em> com "Vídeo enviado: o agente já tá olhando".
          </li>
        </ol>
      </details>

      <Botao
        variante="secundario"
        className="justify-self-start"
        disabled={gerar.isPending}
        onClick={() => {
          if (window.confirm('Gerar um token novo? O Atalho atual para de funcionar até você trocar o token nele.')) gerar.mutate()
        }}
      >
        Gerar outro token
      </Botao>
    </section>
  )
}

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

        <MetasConteudo />

        <EspacoArquivos />

        <CapasReferencias />

        <AtalhoIphone />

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
