import { format, formatDistanceToNowStrict, isToday, isTomorrow, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export const fmt = (iso: string | Date, padrao: string) =>
  format(typeof iso === 'string' ? parseISO(iso) : iso, padrao, { locale: ptBR })

export function quando(iso: string) {
  const d = parseISO(iso)
  if (isToday(d)) return `Hoje, ${fmt(d, 'HH:mm')}`
  if (isTomorrow(d)) return `Amanhã, ${fmt(d, 'HH:mm')}`
  return fmt(d, "EEE, d 'de' MMM · HH:mm")
}

export const daqui = (iso: string) => formatDistanceToNowStrict(parseISO(iso), { locale: ptBR, addSuffix: true })

/** "2026-12-05" -> Date local (sem pular de dia pelo fuso). */
export const dataLocal = (yyyyMMdd: string) => {
  const [a, m, d] = yyyyMMdd.split('-').map(Number)
  return new Date(a, m - 1, d)
}

export const hojeISO = () => format(new Date(), 'yyyy-MM-dd')

/** ISO -> valor de <input type="datetime-local"> */
export const paraInputDataHora = (iso: string | null | undefined) => (iso ? format(parseISO(iso), "yyyy-MM-dd'T'HH:mm") : '')
/** valor de <input type="datetime-local"> -> ISO com fuso */
export const deInputDataHora = (v: string) => (v ? new Date(v).toISOString() : null)
