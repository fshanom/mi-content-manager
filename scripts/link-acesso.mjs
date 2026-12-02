// Gera um link de acesso sem enviar e-mail (útil quando o limite de e-mails do Supabase estoura).
// Uso: node --env-file=.env.production.local scripts/link-acesso.mjs email@exemplo.com [https://app]
import { createClient } from '@supabase/supabase-js'

const [email, app = 'https://mi-content-manager.vercel.app'] = process.argv.slice(2)
if (!email) {
  console.error('Uso: node --env-file=.env.production.local scripts/link-acesso.mjs email@exemplo.com')
  process.exit(1)
}
const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email, options: { redirectTo: `${app}/` } })
if (error) {
  console.error('Erro:', error.message)
  process.exit(1)
}
const destino = new URL(data.properties.action_link).searchParams.get('redirect_to')
console.log(`Volta para: ${destino}`)
console.log(`\nLink (uso único, abra no navegador):\n${data.properties.action_link}`)
