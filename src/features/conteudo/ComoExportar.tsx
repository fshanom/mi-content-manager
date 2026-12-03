import { Link } from 'react-router-dom'
import { REDES } from '../../lib/constantes'
import { useFormatosTecnicos, usePresetsExportacao } from '../../lib/dados'
import type { Conteudo, FormatoTecnico, Rede } from '../../lib/tipos'
import { BotaoCopiar, resumoFormato } from '../estrategia/FormatosTecnicos'
import { IconePlataforma } from './Referencias'

/** Capa/thumbnail que acompanha o formato em cada rede (pelo nome cadastrado no guia). */
const EXTRAS: Partial<Record<Rede, Partial<Record<Conteudo['formato'], RegExp>>>> = {
  instagram: { video_curto: /capa do reels/i },
  tiktok: { video_curto: /^capa$/i },
  youtube: { video_curto: /capa do shorts/i, video_longo: /thumbnail/i },
}

/** "Como exportar": o resumo técnico do formato em cada rede marcada, com "Copiar". */
export function ComoExportar({ conteudo }: { conteudo: Conteudo }) {
  const { data: formatos = [] } = useFormatosTecnicos()
  const { data: presets = [] } = usePresetsExportacao()
  const tipoVideo = conteudo.formato === 'video_longo' ? 'horizontal_longo' : conteudo.formato === 'video_curto' || conteudo.formato === 'story' ? 'vertical_curto' : null
  const linhas = conteudo.redes
    .map((rede) => {
      const daRede = formatos.filter((f) => f.rede === rede)
      const principal = daRede.find((f) => f.formato_app === conteudo.formato)
      const extra = EXTRAS[rede]?.[conteudo.formato]
      const capa = extra ? daRede.find((f) => !f.formato_app && extra.test(f.nome)) : undefined
      return { rede, itens: [principal, capa].filter(Boolean) as FormatoTecnico[] }
    })
    .filter((l) => l.itens.length)
  const presetsDoTipo = tipoVideo ? presets.filter((p) => p.tipo === tipoVideo && p.resumo) : []

  if (!linhas.length && !presetsDoTipo.length) return null
  const tudo = linhas.flatMap((l) => l.itens.map((f) => `${REDES.find((r) => r.id === l.rede)?.rotulo}: ${resumoFormato(f)}`)).join('\n')

  return (
    <section className="card flex flex-col gap-3 p-4" aria-labelledby="como-exportar">
      <div className="flex items-center justify-between gap-2">
        <h2 id="como-exportar" className="rotulo">
          Como exportar
        </h2>
        {tudo && <BotaoCopiar texto={tudo} rotulo="Copiar tudo" />}
      </div>
      {linhas.map((l) => (
        <div key={l.rede} className="flex flex-col gap-1.5">
          <Link to={`/estrategia/${l.rede}`} className="flex items-center gap-1.5 text-xs text-cinza-claro hover:text-diagnostico">
            <IconePlataforma p={l.rede} size={12} /> {REDES.find((r) => r.id === l.rede)?.rotulo} · ver o guia →
          </Link>
          {l.itens.map((f) => (
            <p key={f.id} className="text-xs leading-relaxed text-diagnostico">
              <strong>{f.nome}:</strong> {[f.resolucao, f.proporcao, f.fps && `${f.fps} fps`, f.duracao].filter(Boolean).join(' · ')}
              {f.zona_segura && <span className="block text-cinza-claro">Zona segura: {f.zona_segura}</span>}
            </p>
          ))}
        </div>
      ))}
      {presetsDoTipo.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-white/5 pt-3">
          <span className="text-xs text-cinza-claro">Exportar ({tipoVideo === 'vertical_curto' ? 'vertical curto' : 'horizontal longo'}):</span>
          {presetsDoTipo.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="min-w-0 truncate">
                <strong>{p.programa}</strong> <span className="text-cinza-claro">· {p.resumo}</span>
              </span>
              <BotaoCopiar texto={`${p.programa} · ${p.resumo}`} rotulo="" />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
