import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'
import { createEvents, type EventAttributes } from 'ics'

const ROTULO: Record<string, string> = { ensaio: 'Ensaio', show: 'Show', reuniao: 'Reunião', gravacao: 'Gravação', outro: 'Encontro' }

/** Feed .ics para assinar no Google/Apple Calendar. Protegido por token secreto. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

  const { data: cfg } = await supabase.from('config').select('ics_token').single()
  if (!cfg || req.query.token !== cfg.ics_token) return res.status(401).send('token inválido')

  const desde = new Date(Date.now() - 30 * 86400000).toISOString()
  const { data: encontros, error } = await supabase.from('encontros').select('*').gte('inicio', desde).order('inicio')
  if (error) return res.status(500).send(error.message)

  const { data: roteiros } = await supabase.from('conteudos').select('titulo, encontro_id, ordem_gravacao').not('encontro_id', 'is', null).order('ordem_gravacao')

  const eventos: EventAttributes[] = (encontros ?? []).map((e) => {
    const inicio = new Date(e.inicio).getTime()
    const fim = e.fim ? new Date(e.fim).getTime() : inicio + 2 * 3600_000
    const roteiro = (roteiros ?? []).filter((c) => c.encontro_id === e.id).map((c, i) => `${i + 1}. ${c.titulo}`)
    const descricao = [e.notas, roteiro.length ? `Roteiro de gravação:\n${roteiro.join('\n')}` : null].filter(Boolean).join('\n\n')
    return {
      uid: `${e.id}@mi-content-manager`,
      title: `${ROTULO[e.tipo] ?? 'Encontro'} · ${e.titulo}`,
      start: inicio,
      startInputType: 'utc',
      startOutputType: 'utc',
      end: fim,
      endInputType: 'utc',
      endOutputType: 'utc',
      location: e.local ?? undefined,
      description: descricao || undefined,
      lastModified: new Date(e.updated_at).getTime(),
    }
  })

  const { error: erroIcs, value } = createEvents(eventos, { calName: 'Memórias Idôneas', productId: 'mi-content-manager' })
  if (erroIcs || !value) return res.status(500).send(String(erroIcs))

  res.setHeader('content-type', 'text/calendar; charset=utf-8')
  res.setHeader('cache-control', 's-maxage=900')
  return res.status(200).send(value)
}
