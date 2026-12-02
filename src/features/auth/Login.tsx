import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Botao } from '../../components/ui'

export function Login() {
  const [email, setEmail] = useState('')
  const [estado, setEstado] = useState<'parado' | 'enviando' | 'enviado' | 'erro'>('parado')
  const [erro, setErro] = useState('')

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEstado('enviando')
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/` },
    })
    if (error) {
      setErro(error.message)
      setEstado('erro')
    } else setEstado('enviado')
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-10 px-6">
      <img src="/brand/logo-09.svg" alt="Memórias Idôneas" className="w-72 max-w-full" />
      <div className="w-full max-w-sm">
        {estado === 'enviado' ? (
          <div className="card p-6 text-center">
            <p className="text-lg">Confere teu e-mail.</p>
            <p className="mt-2 text-sm text-cinza-claro">
              O link pra entrar foi pra <span className="text-diagnostico">{email}</span>.
            </p>
          </div>
        ) : (
          <form onSubmit={entrar} className="flex flex-col gap-3">
            <span className="rotulo text-center">MI Content Manager</span>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="seu e-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="campo py-3 text-center"
            />
            <Botao type="submit" disabled={estado === 'enviando'} className="py-3">
              {estado === 'enviando' ? 'Enviando…' : 'Receber link de acesso'}
            </Botao>
            {estado === 'erro' && <p className="text-center text-sm text-[#d8a59a]">{erro}</p>}
          </form>
        )}
      </div>
    </div>
  )
}

export function ForaDaBanda() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <img src="/brand/logo-03.svg" alt="" className="h-24 w-24" />
      <p className="max-w-xs text-lg">
        Esse e-mail ainda não está na <span className="destaque">lista</span> da banda.
      </p>
      <p className="max-w-xs text-sm text-cinza-claro">Pede pra alguém cadastrar teu e-mail em membros.</p>
      <Botao variante="secundario" onClick={() => supabase.auth.signOut()}>
        Sair
      </Botao>
    </div>
  )
}
