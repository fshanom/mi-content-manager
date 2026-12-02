# MI Content Manager

A central da **Memórias Idôneas**: agenda, demandas e conteúdo num lugar só, com edição pelos três integrantes.

- **Início:** o próximo encontro (com o roteiro, se for dia de gravação), demandas atrasadas e o que falta postar.
- **Agenda:** ensaios, shows, reuniões e gravações em calendário (mês, semana e lista). Mostra também prazos e publicações.
- **Encontro:** detalhes, demandas do dia e, em dias de gravação, o **roteiro**: você escolhe ideias do banco, ordena arrastando e marca "gravado".
- **Demandas:** kanban (A fazer → Fazendo → Travada → Feita) ou lista com filtros.
- **Conteúdo:** banco de ideias com referências do Instagram, TikTok e YouTube, num pipeline Ideia → Aprovada → Agendada → Gravada → Em edição → Publicada.
- **Nova ideia ("+"):** cola um link e pronto. No Android, dá pra compartilhar direto do Insta ou do TikTok pro app instalado.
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

- **Login local:** digite `filipe@exemplo.com` (ou gabriel@/marcus@) e abra o e-mail no Mailpit, em http://127.0.0.1:54324.
- **Testes das regras do banco:** `npm run test:db`.
- **Painel do banco (Studio):** http://127.0.0.1:54323.

## Colocar no ar
1. **Supabase:** crie um projeto em supabase.com e depois rode:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
2. **Integrantes:** no SQL Editor do Supabase, cadastre os três **com os e-mails reais**:
   ```sql
   insert into membros (nome, apelido, email, cor) values
     ('Filipe Shanom', 'Filipe', '<email>', '#E8E3D1'),
     ('Gabriel Shanom', 'Gabriel', '<email>', '#A9A69D'),
     ('Marcus Filipe Andrade', 'Marcus', '<email>', '#5D7093');
   ```
   O login fica ligado ao integrante pelo e-mail, de forma automática. Quem não está em `membros` entra, mas não vê nada.
   - Em *Authentication → Sign In / Providers*, você pode desligar "Allow new users to sign up" e convidar os três em *Users → Invite*.
3. **Vercel:** importe o repositório (o framework é detectado como Vite) e configure as variáveis de ambiente:
   - `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, para o front;
   - `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, só para as funções `api/`.
4. **URLs de login:** no Supabase, em *Authentication → URL Configuration*, coloque a URL da Vercel em *Site URL* e em *Redirect URLs*.

## Estrutura
```
supabase/migrations/   schema, RLS (só membros acessam) e triggers
supabase/seed.sql      dados de exemplo (e-mails fictícios)
api/agenda.ics.ts      feed de calendário (protegido por token)
api/preview.ts         prévia de links do TikTok e do YouTube (oEmbed)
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
