# MI Content Manager

A central da **Memórias Idôneas**: agenda, demandas e conteúdo num lugar só, com edição pelos três integrantes.

- **Início:** o próximo encontro (com o roteiro, se for dia de gravação), demandas atrasadas e o que falta postar.
- **Agenda:** ensaios, shows, reuniões e gravações em calendário (mês, semana e lista). Mostra também prazos e publicações.
- **Encontro:** detalhes, demandas do dia e, em dias de gravação, o **roteiro**: você escolhe ideias do banco, ordena arrastando e marca "gravado".
- **Demandas:** kanban (A fazer → Fazendo → Travada → Feita) ou lista com filtros.
- **Conteúdo:** banco de ideias com referências do Instagram, TikTok e YouTube, num pipeline Ideia → Aprovada → Agendada → Gravada → Em edição → Publicada.
- **Nova ideia ("+"):** cola um link e pronto. No Android, dá pra compartilhar direto do Insta ou do TikTok pro app instalado. No iPhone, um Atalho (passo a passo em *Ajustes*) faz o mesmo e pergunta título, formato e redes.
- **Ajustes:** perfil e link do feed `.ics` para assinar a agenda no Google ou Apple Calendar.

Tudo atualiza em tempo real entre os três.

## Stack
Vite + React + TypeScript, Tailwind v4, TanStack Query, dnd-kit, FullCalendar v7, Supabase (Postgres, Auth com magic link, RLS e Realtime) e Vercel (SPA + funções em `api/`). PWA instalável.

## Rodar local
Precisa de Docker (OrbStack) e Node 22.

```bash
npm install
npm run db:start          # sobe o Supabase local, aplica as migrations e o seed
cp .env.example .env.local  # cole as chaves que o db:start mostra (ANON_KEY e SERVICE_ROLE_KEY)
npm run dev               # http://127.0.0.1:5173
```

- **Login local:** em *Criar conta*, use `filipe@exemplo.com` (ou gabriel@/marcus@) com uma senha de pelo menos 8 caracteres. Os e-mails de recuperação de senha chegam no Mailpit, em http://127.0.0.1:54324.
- **Testes das regras do banco:** `npm run test:db`.
- **Painel do banco (Studio):** http://127.0.0.1:54323.

## Colocar no ar
1. **Supabase:** crie um projeto em supabase.com e depois rode:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
2. **Integrantes:** antes de qualquer um criar conta, cadastre os três no SQL Editor do Supabase, **com os e-mails reais**:
   ```sql
   insert into membros (nome, apelido, email, cor) values
     ('Filipe Shanom', 'Filipe', '<email>', '#E8E3D1'),
     ('Gabriel Shanom', 'Gabriel', '<email>', '#A9A69D'),
     ('Marcus Filipe Andrade', 'Marcus', '<email>', '#5D7093');
   ```
   - O acesso é por **e-mail + senha**. Cada um cria a conta na tela *Criar conta*, e o banco recusa e-mails que não estão em `membros`.
   - Em *Authentication → Sign In / Providers → Email*, desligue **Confirm email**. Sem isso, cada cadastro manda um e-mail, e o SMTP gratuito só envia uns 2 por hora.
   - O e-mail serve só para **recuperar a senha** (*Esqueci a senha*). Para não esbarrar no limite de envios, dá para configurar um SMTP próprio (ex.: Resend) em *Authentication → Emails → SMTP Settings*.
   - **Risco aceito:** sem confirmação de e-mail, quem souber o e-mail de um integrante poderia criar a conta antes dele. Depois que os três criarem conta, isso não é mais possível.
   - **Acesso sem e-mail (admin):** `node --env-file=.env.production.local scripts/link-acesso.mjs <email>` gera um link de entrada direto, usando a service key.
3. **Vercel:** importe o repositório (o framework é detectado como Vite) e configure as variáveis de ambiente:
   - `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, para o front;
   - `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, só para as funções `api/`.
4. **URLs de retorno:** no Supabase, em *Authentication → URL Configuration*, coloque `https://mi-content-manager.vercel.app` em *Site URL* e `https://mi-content-manager.vercel.app/**` em *Redirect URLs*. A recuperação de senha depende disso.

## Estrutura
```
supabase/migrations/   schema, RLS (só membros acessam) e triggers
supabase/seed.sql      dados de exemplo (e-mails fictícios)
api/agenda.ics.ts      feed de calendário (protegido por token)
api/preview.ts         prévia de links do TikTok e do YouTube (oEmbed)
api/captura.ts         salva ideias vindas do Atalho do iPhone (token pessoal)
src/lib/               cliente Supabase, hooks de dados, tipos, datas
src/components/        layout, Kanban genérico, título com letras misturadas, UI
src/features/          inicio, agenda, demandas, conteudo, config, auth
scripts/testar-banco.mjs  testes de RLS e triggers
```

## Identidade visual
Segue o manual de Nathan Muzy dos Santos (`~/memorias-idoneas-identidade/GUIA-DE-IDENTIDADE.md`):
- **Cores:** paleta tradicional (Funeral da saudade #111314, Diagnóstico #E8E3D1 e os cinzas), com os azuis só em usos pontuais.
- **Tipografia:** ITC Avant Garde nos textos. Os títulos de seção usam a mistura de letras (Overused Grotesk Black, Kodus Pixel, Grenze Gotisch, Newsreader, Rosarivo e Germania One).
- **Logos:** o selo MI e a assinatura horizontal vêm do kit oficial.

> ⚠️ **Licença da fonte:** a ITC Avant Garde é comercial, e servi-la na web (`public/fonts/avantgarde-*.woff2`) normalmente exige licença de webfont. Como o app é privado, ela está aqui para uso da banda. Se quiserem evitar o risco, troquem os arquivos por uma fonte livre parecida (ex.: Questrial) e ajustem `--font-sans` em `src/index.css`. As outras fontes são OFL (livres).

## Deploy automático (GitHub Actions)
`.github/workflows/deploy.yml`:
- **Pull request:** checa os tipos e roda o build.
- **Push na `main`:** checa → aplica as migrations no Supabase (`supabase db push`) → publica na Vercel (produção).

O `seed.sql` nunca vai para produção. Enquanto os segredos não estiverem configurados, os passos de deploy são pulados com um aviso, sem falhar.

Os segredos ficam no environment **PRD** (*Settings → Environments → PRD*):

| Segredo | Onde pegar |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access Tokens |
| `SUPABASE_PROJECT_ID` | o *ref* do projeto (Project Settings → General) |
| `SUPABASE_DB_PASSWORD` | a senha do banco, definida ao criar o projeto |
| `VERCEL_TOKEN` | vercel.com → Account Settings → Tokens |
| `VERCEL_ORG_ID` e `VERCEL_PROJECT_ID` | rode `npx vercel link` na pasta e copie de `.vercel/project.json` |

As variáveis do app (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) ficam no painel da Vercel, em *Project → Settings → Environment Variables*. O pipeline baixa essas variáveis com `vercel pull`. O `vercel.json` desliga o deploy automático da própria Vercel, para não publicar duas vezes.
