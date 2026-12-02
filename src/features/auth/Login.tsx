import clsx from 'clsx'
import { useState } from 'react'
import { Botao } from '../../components/ui'
import { SENHA_MINIMA, erroAuth, useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'

type Modo = 'entrar' | 'criar' | 'esqueci'

const TITULOS: Record<Modo, string> = { entrar: 'Entrar', criar: 'Criar conta', esqueci: 'Recuperar senha' }

export function Login() {
  const [modo, setModo] = useState<Modo>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [emailEnviado, setEmailEnviado] = useState(false)

  const trocar = (m: Modo) => {
    setModo(m)
    setErro('')
    setSenha('')
    setConfirmacao('')
    setEmailEnviado(false)
  }

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setErro('')
    const mail = email.trim()

    if (modo === 'criar') {
      if (senha.length < SENHA_MINIMA) return setErro(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`)
      if (senha !== confirmacao) return setErro('As senhas não batem.')
    }

    setEnviando(true)
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password: senha })
        if (error) setErro(erroAuth(error.message))
      } else if (modo === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email: mail, password: senha })
        if (error) setErro(erroAuth(error.message))
        // Com "Confirm email" ligado no Supabase, não vem sessão: avisa em vez de ficar parado.
        else if (!data.session) setErro('Conta criada. Confirma pelo e-mail que o Supabase mandou e depois entra.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: `${window.location.origin}/redefinir-senha` })
        if (error) setErro(erroAuth(error.message))
        else setEmailEnviado(true)
      }
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-10 px-6 py-10">
      <img src="/brand/logo-09.svg" alt="Memórias Idôneas" className="w-72 max-w-full" />

      <div className="w-full max-w-sm">
        {modo !== 'esqueci' && (
          <div className="mb-5 grid grid-cols-2 rounded-full border border-white/10 p-0.5">
            {(['entrar', 'criar'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => trocar(m)}
                className={clsx(
                  'rounded-full py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition',
                  modo === m ? 'bg-diagnostico text-funeral' : 'text-cinza-claro hover:text-diagnostico',
                )}
              >
                {TITULOS[m]}
              </button>
            ))}
          </div>
        )}

        {modo === 'esqueci' && emailEnviado ? (
          <div className="card p-6 text-center">
            <p className="text-lg">Confere teu e-mail.</p>
            <p className="mt-2 text-sm text-cinza-claro">
              Se <span className="text-diagnostico">{email}</span> tiver conta, o link pra criar uma senha nova chega em instantes.
            </p>
            <Botao variante="fantasma" className="mt-4" onClick={() => trocar('entrar')}>
              Voltar
            </Botao>
          </div>
        ) : (
          <form onSubmit={enviar} className="flex flex-col gap-3">
            {modo === 'esqueci' && (
              <>
                <span className="rotulo text-center">Recuperar senha</span>
                <p className="text-center text-sm text-cinza-claro">A gente manda um link pro teu e-mail.</p>
              </>
            )}
            {modo === 'criar' && <p className="text-center text-sm text-cinza-claro">Só pra quem está na lista da banda.</p>}

            <input
              type="email"
              required
              autoComplete="email"
              placeholder="e-mail"
              aria-label="E-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="campo py-3"
            />
            {modo !== 'esqueci' && (
              <input
                type="password"
                required
                autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
                placeholder={modo === 'criar' ? `senha (mín. ${SENHA_MINIMA} caracteres)` : 'senha'}
                aria-label="Senha"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="campo py-3"
              />
            )}
            {modo === 'criar' && (
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="repete a senha"
                aria-label="Confirmar senha"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
                className="campo py-3"
              />
            )}

            <Botao type="submit" disabled={enviando} className="py-3">
              {enviando ? '…' : modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Mandar link'}
            </Botao>

            {erro && (
              <p role="alert" className="text-center text-sm text-[#d8a59a]">
                {erro}
              </p>
            )}

            {modo === 'entrar' && (
              <button type="button" onClick={() => trocar('esqueci')} className="mt-1 text-center text-xs text-cinza-claro hover:text-diagnostico">
                Esqueci a senha
              </button>
            )}
            {modo === 'esqueci' && (
              <button type="button" onClick={() => trocar('entrar')} className="mt-1 text-center text-xs text-cinza-claro hover:text-diagnostico">
                Voltar pro login
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  )
}

/** Formulário de nova senha (usado na recuperação e em Ajustes). */
export function FormNovaSenha({ aoConcluir, textoBotao = 'Salvar senha' }: { aoConcluir?: () => void; textoBotao?: string }) {
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null)

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (senha.length < SENHA_MINIMA) return setMsg({ tipo: 'erro', texto: `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` })
    if (senha !== confirmacao) return setMsg({ tipo: 'erro', texto: 'As senhas não batem.' })
    setEnviando(true)
    const { error } = await supabase.auth.updateUser({ password: senha })
    setEnviando(false)
    if (error) return setMsg({ tipo: 'erro', texto: erroAuth(error.message) })
    setSenha('')
    setConfirmacao('')
    setMsg({ tipo: 'ok', texto: 'Senha trocada.' })
    aoConcluir?.()
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <input type="password" required autoComplete="new-password" placeholder={`nova senha (mín. ${SENHA_MINIMA})`} aria-label="Nova senha" value={senha} onChange={(e) => setSenha(e.target.value)} className="campo py-2.5" />
      <input type="password" required autoComplete="new-password" placeholder="repete a nova senha" aria-label="Confirmar nova senha" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} className="campo py-2.5" />
      <Botao type="submit" disabled={enviando} className="self-start">
        {enviando ? '…' : textoBotao}
      </Botao>
      {msg && (
        <p role={msg.tipo === 'erro' ? 'alert' : 'status'} className={clsx('text-sm', msg.tipo === 'erro' ? 'text-[#d8a59a]' : 'text-cinza-claro')}>
          {msg.texto}
        </p>
      )}
    </form>
  )
}

/** Tela mostrada quando a pessoa chega pelo link de recuperação. */
export function RedefinirSenha() {
  const { fimRecuperacao } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-10 px-6">
      <img src="/brand/logo-03.svg" alt="" className="h-24 w-24" />
      <div className="w-full max-w-sm">
        <span className="rotulo mb-1 block text-center">Senha nova</span>
        <p className="mb-5 text-center text-sm text-cinza-claro">Escolhe uma senha e segue.</p>
        <FormNovaSenha
          textoBotao="Salvar e entrar"
          aoConcluir={() => {
            window.history.replaceState(null, '', '/')
            fimRecuperacao()
          }}
        />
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
