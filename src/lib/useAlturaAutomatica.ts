import { useLayoutEffect, type RefObject } from 'react'

/**
 * Textarea que cresce com o texto. Recalcula quando o texto muda, quando a largura muda e
 * quando as fontes terminam de carregar (a fonte da banda é mais larga que a provisória:
 * medir antes cortava a última linha).
 */
export function useAlturaAutomatica(ref: RefObject<HTMLTextAreaElement | null>, valor: string | undefined) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ajustar = () => {
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    }
    ajustar()
    let vivo = true
    document.fonts?.ready.then(() => vivo && ajustar())
    const obs = new ResizeObserver(ajustar)
    obs.observe(el)
    return () => {
      vivo = false
      obs.disconnect()
    }
  }, [ref, valor])
}
