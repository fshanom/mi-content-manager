import clsx from 'clsx'
import { Check, Film, Loader2, RotateCw, Sparkles } from 'lucide-react'
import { useRef, useState } from 'react'
import { Botao, Chip } from '../../components/ui'
import { FORMATOS, REDES, SITUACOES } from '../../lib/constantes'
import { useEnviarVideoAnalise, usePedirAnalise } from '../../lib/dados'
import type { Analise, Conteudo, ResultadoAnalise } from '../../lib/tipos'
import { BotaoCopiar } from '../estrategia/FormatosTecnicos'
import { IconePlataforma } from './Referencias'

const rotulo = <T extends string>(lista: { id: T; rotulo: string }[], id: T) => lista.find((x) => x.id === id)?.rotulo ?? id
const mesmoConjunto = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

const MODO: Record<NonNullable<Analise['modo']>, string> = {
  video: 'pelo vídeo',
  youtube: 'pelo vídeo do YouTube',
  legenda_capa: 'só pela legenda e capa',
  texto: 'pela ideia escrita',
}

const pendente = (a?: Analise | null) => a?.status === 'na_fila' || a?.status === 'analisando'

/** O roteiro sugerido em markdown (o mesmo formato que a tarefa grava quando o campo estava vazio). */
function roteiroEmTexto(r: ResultadoAnalise) {
  const planos = r.roteiro.map((p, i) => `${i + 1}. ${p.plano}${p.duracao ? ` (${p.duracao})` : ''}`).join('\n')
  const ter = r.precisa_ter.length ? `\n\n**Precisa ter:** ${r.precisa_ter.join(', ')}` : ''
  return `${planos}${ter}`.trim()
}

/** Marca no card do board: analisando, ou ainda sem análise (só nas que estão andando). */
export function TagAnalise({ c, analise }: { c: Conteudo; analise: Analise | null }) {
  if (pendente(analise))
    return (
      <Chip className="!border-anedonia/60 !text-diagnostico">
        <Loader2 size={10} className="animate-spin" /> analisando
      </Chip>
    )
  if (!analise && c.status !== 'publicada' && c.status !== 'descartada')
    return (
      <span className="text-cinza-escuro" title="O agente ainda não olhou essa ideia" aria-label="Ainda não analisado">
        <Sparkles size={11} className="opacity-60" />
      </span>
    )
  return null
}

/**
 * "Sugestões do agente" na página do conteúdo. Nada é sobrescrito sozinho: o agente só preencheu
 * o que estava vazio (lista em `aplicados`); o resto vem com "Aplicar".
 */
export function SugestoesAgente({
  conteudo,
  analise,
  aoAplicar,
}: {
  conteudo: Conteudo
  analise: Analise | null
  aoAplicar: (campos: Partial<Conteudo>) => Promise<void>
}) {
  const pedir = usePedirAnalise()
  const enviar = useEnviarVideoAnalise()
  const seletor = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState('')
  const [aplicando, setAplicando] = useState('')

  const acao = async (fn: () => Promise<unknown>) => {
    setErro('')
    try {
      await fn()
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }
  const analisar = () => acao(() => pedir.mutateAsync({ conteudo_id: conteudo.id, forcar: true }))
  const enviarVideo = (arquivo?: File) => arquivo && acao(() => enviar.mutateAsync({ conteudoId: conteudo.id, arquivo }))
  const aplicar = (chave: string, campos: Partial<Conteudo>) =>
    acao(async () => {
      setAplicando(chave)
      try {
        await aoAplicar(campos)
      } finally {
        setAplicando('')
      }
    })

  const botaoVideo = (
    <>
      <Botao variante="fantasma" disabled={enviar.isPending} onClick={() => seletor.current?.click()}>
        {enviar.isPending ? <Loader2 size={13} className="animate-spin" /> : <Film size={13} />} {enviar.isPending ? 'Enviando…' : 'Enviar vídeo'}
      </Botao>
      <input
        ref={seletor}
        type="file"
        accept="video/*"
        hidden
        onChange={(e) => {
          enviarVideo(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </>
  )
  const rodapeErro = erro && (
    <p role="alert" className="text-xs text-[#d8a59a]">
      {erro}
    </p>
  )

  /* ---------- sem análise / na fila / falhou ---------- */
  if (!analise || pendente(analise) || analise.status === 'falhou' || !analise.resultado) {
    return (
      <section className="card flex flex-col gap-3 p-4" aria-labelledby="sugestoes-agente">
        <h2 id="sugestoes-agente" className="rotulo flex items-center gap-1.5">
          <Sparkles size={13} /> Sugestões do agente
        </h2>
        {pendente(analise) ? (
          <p className="flex items-center gap-2 text-sm text-cinza-claro" role="status">
            <Loader2 size={14} className="animate-spin" /> Analisando… leva de 1 a 3 minutos. Pode seguir usando o app.
          </p>
        ) : analise?.status === 'falhou' ? (
          <p className="text-sm text-cinza-claro">
            Não deu pra analisar{analise.erro ? `: ${analise.erro}` : '.'}
          </p>
        ) : (
          <p className="text-sm text-cinza-claro">O agente ainda não olhou essa ideia. Ele sugere onde gravar, o roteiro e textos pra tela.</p>
        )}
        {!pendente(analise) && (
          <div className="flex flex-wrap items-center gap-2">
            <Botao variante="secundario" disabled={pedir.isPending} onClick={analisar}>
              {analise ? <RotateCw size={13} /> : <Sparkles size={13} />} {analise ? 'Tentar de novo' : 'Analisar'}
            </Botao>
            {botaoVideo}
          </div>
        )}
        {rodapeErro}
      </section>
    )
  }

  /* ---------- pronta / parcial ---------- */
  const r = analise.resultado
  const roteiro = roteiroEmTexto(r)
  const itens = [
    {
      chave: 'titulo',
      rotulo: 'Título',
      valor: r.titulo,
      feito: !r.titulo || conteudo.titulo === r.titulo,
      campos: { titulo: r.titulo },
    },
    {
      chave: 'formato',
      rotulo: 'Formato',
      valor: rotulo(FORMATOS, r.formato) + (r.estatico ? ' · frame estático' : ''),
      feito: conteudo.formato === r.formato,
      campos: { formato: r.formato },
    },
    {
      chave: 'gravacao',
      rotulo: 'Como gravar',
      valor: (
        <>
          {r.situacoes.map((s) => rotulo(SITUACOES, s)).join(', ') || '—'}
          {r.precisa_apoio && <span className="block text-cinza-claro">🎥 Precisa de alguém filmando{r.motivo_apoio ? `: ${r.motivo_apoio}` : ''}</span>}
        </>
      ),
      feito: mesmoConjunto(conteudo.situacoes, r.situacoes) && conteudo.precisa_apoio === r.precisa_apoio,
      campos: { situacoes: r.situacoes, precisa_apoio: r.precisa_apoio },
    },
    {
      chave: 'redes',
      rotulo: 'Redes',
      valor: (
        <span className="inline-flex flex-wrap items-center gap-2">
          {r.redes.map((x) => (
            <span key={x} className="inline-flex items-center gap-1">
              <IconePlataforma p={x} size={12} /> {rotulo(REDES, x)}
            </span>
          ))}
        </span>
      ),
      feito: mesmoConjunto(conteudo.redes, r.redes),
      campos: { redes: r.redes },
    },
  ]
  const roteiroUsado = !!conteudo.descricao?.includes(r.roteiro[0]?.plano ?? '\u0000')
  const pendentes = itens.filter((i) => !i.feito)

  const aplicarTudo = () => {
    const campos: Partial<Conteudo> = Object.assign({}, ...pendentes.map((i) => i.campos))
    if (!roteiroUsado && roteiro) campos.descricao = juntarRoteiro(conteudo.descricao, roteiro)
    return aplicar('tudo', campos)
  }

  return (
    <section className="card flex flex-col gap-4 p-4" aria-labelledby="sugestoes-agente">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sugestoes-agente" className="rotulo flex items-center gap-1.5">
          <Sparkles size={13} /> Sugestões do agente
        </h2>
        <span className="text-[11px] text-cinza-escuro">{analise.modo ? MODO[analise.modo] : ''}</span>
      </div>

      {analise.status === 'parcial' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-cinza-claro">
          <span className="min-w-0 flex-1">Não consegui pegar o vídeo: analisei só a legenda e a capa. Envie o vídeo pra uma análise completa.</span>
          {botaoVideo}
        </div>
      )}

      {r.resumo && (
        <p className="text-sm leading-relaxed">
          {r.resumo}
          {r.tipo && <span className="text-cinza-claro"> · {r.tipo}</span>}
        </p>
      )}

      {/* campos do app: o que já bate fica com ✓, o resto com "Aplicar" */}
      <ul className="flex flex-col divide-y divide-white/5">
        {itens.map((i) => (
          <li key={i.chave} className="flex items-start gap-3 py-2 text-sm">
            <span className="rotulo w-24 shrink-0 pt-0.5 !text-[10px]">{i.rotulo}</span>
            <span className="min-w-0 flex-1">{i.valor}</span>
            {i.feito ? (
              <span className="flex shrink-0 items-center gap-1 pt-0.5 text-xs text-cinza-claro" title={analise.aplicados.includes(i.chave) ? 'Preenchido pelo agente' : 'Já está assim'}>
                <Check size={13} /> {analise.aplicados.some((a) => i.chave === a || (i.chave === 'gravacao' && a === 'situacoes')) ? 'preenchido' : 'ok'}
              </span>
            ) : (
              <Botao variante="fantasma" className="!py-0.5" disabled={!!aplicando} onClick={() => aplicar(i.chave, i.campos)}>
                {aplicando === i.chave ? 'Aplicando…' : 'Aplicar'}
              </Botao>
            )}
          </li>
        ))}
      </ul>

      {r.sugestoes_texto.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="rotulo !text-[10px]">Textos pra tela ou legenda</span>
          {r.sugestoes_texto.map((t) => (
            <div key={t} className="flex items-center gap-2 rounded-xl bg-white/[0.03] px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1">{t}</span>
              <BotaoCopiar texto={t} rotulo="" />
            </div>
          ))}
        </div>
      )}

      {r.roteiro.length > 0 && (
        <Recolhivel abertoNoInicio={!roteiroUsado}>
          <summary className="rotulo cursor-pointer list-none !text-[10px] marker:hidden">
            Roteiro sugerido <span className="text-cinza-escuro group-open:hidden">· ver</span>
          </summary>
          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm leading-relaxed">
            {r.roteiro.map((p, i) => (
              <li key={i}>
                {p.plano} {p.duracao && <span className="text-cinza-claro">({p.duracao})</span>}
              </li>
            ))}
          </ol>
          {r.precisa_ter.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {r.precisa_ter.map((x) => (
                <Chip key={x}>{x}</Chip>
              ))}
            </div>
          )}
          <div className="mt-2">
            {roteiroUsado ? (
              <span className="flex items-center gap-1 text-xs text-cinza-claro">
                <Check size={13} /> {analise.aplicados.includes('descricao') ? 'Preenchido no roteiro' : 'Já está no roteiro'}
              </span>
            ) : (
              <Botao variante="secundario" disabled={!!aplicando} onClick={() => aplicar('roteiro', { descricao: juntarRoteiro(conteudo.descricao, roteiro) })}>
                {aplicando === 'roteiro' ? 'Aplicando…' : conteudo.descricao?.trim() ? 'Juntar ao roteiro' : 'Usar no roteiro'}
              </Botao>
            )}
          </div>
        </Recolhivel>
      )}

      {(r.texto_na_tela.length > 0 || r.audio) && (
        <details className="group">
          <summary className="rotulo cursor-pointer list-none !text-[10px]">
            Na referência <span className="text-cinza-escuro group-open:hidden">· texto na tela e áudio</span>
          </summary>
          <div className="mt-2 flex flex-col gap-1 text-sm">
            {r.texto_na_tela.map((t) => (
              <p key={t} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">“{t}”</span>
                <BotaoCopiar texto={t} rotulo="" />
              </p>
            ))}
            {r.audio && <p className="text-cinza-claro">Áudio: {r.audio}</p>}
          </div>
        </details>
      )}

      <div className={clsx('flex flex-wrap items-center gap-2 border-t border-white/5 pt-3')}>
        {(pendentes.length > 0 || (!roteiroUsado && r.roteiro.length > 0)) && (
          <Botao variante="secundario" disabled={!!aplicando} onClick={aplicarTudo}>
            {aplicando === 'tudo' ? 'Aplicando…' : 'Aplicar tudo'}
          </Botao>
        )}
        <Botao variante="fantasma" disabled={pedir.isPending} onClick={analisar}>
          <RotateCw size={13} /> Analisar de novo
        </Botao>
        {analise.status !== 'parcial' && botaoVideo}
      </div>
      {rodapeErro}
    </section>
  )
}

/** <details> que só decide no início se abre (não fecha sozinho quando o roteiro é usado). */
function Recolhivel({ abertoNoInicio, children }: { abertoNoInicio: boolean; children: React.ReactNode }) {
  const [aberto, setAberto] = useState(abertoNoInicio)
  return (
    <details open={aberto} onToggle={(e) => setAberto(e.currentTarget.open)} className="group">
      {children}
    </details>
  )
}

/** Roteiro sugerido no campo vazio, ou no fim do que já tem (nunca apaga o que a banda escreveu). */
function juntarRoteiro(atual: string | null, sugerido: string) {
  return atual?.trim() ? `${atual.trimEnd()}\n\n**Roteiro sugerido pelo agente:**\n${sugerido}` : sugerido
}
