import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'

interface EstadoAuth {
  sessao: Session | null
  carregando: boolean
  /** true quando a pessoa chegou pelo link de "esqueci a senha" e precisa definir uma nova. */
  recuperando: boolean
  fimRecuperacao: () => void
}

const AuthContext = createContext<EstadoAuth>({ sessao: null, carregando: true, recuperando: false, fimRecuperacao: () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [recuperando, setRecuperando] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session)
      setCarregando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      if (evento === 'PASSWORD_RECOVERY') setRecuperando(true)
      if (evento === 'SIGNED_OUT') setRecuperando(false)
      setSessao(s)
      setCarregando(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider value={{ sessao, carregando, recuperando, fimRecuperacao: () => setRecuperando(false) }}>{children}</AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)

export const SENHA_MINIMA = 8

/** Mensagens do Supabase Auth traduzidas para a voz da banda. */
export function erroAuth(mensagem: string): string {
  const m = mensagem.toLowerCase()
  if (m.includes('invalid login credentials')) return 'E-mail ou senha não batem.'
  if (m.includes('email_nao_autorizado') || m.includes('database error saving new user')) return 'Esse e-mail não está na lista da banda.'
  if (m.includes('already registered') || m.includes('already been registered')) return 'Esse e-mail já tem conta. Entra ou recupera a senha.'
  if (m.includes('rate limit')) return 'Muitos e-mails em pouco tempo. Tenta de novo em uma hora.'
  if (m.includes('password should be') || m.includes('weak password')) return `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`
  if (m.includes('same password') || m.includes('should be different')) return 'A nova senha precisa ser diferente da atual.'
  if (m.includes('email not confirmed')) return 'Esse e-mail ainda não foi confirmado.'
  return mensagem
}
