# MI Content Manager: memória do projeto

App web da banda **Memórias Idôneas** (Gabriel Shanom, Filipe Shanom e Marcus Filipe Andrade) para gerenciar a agenda, as demandas e o conteúdo das redes. Os três editam tudo. Produção: https://mi-content-manager.vercel.app

> ⚠️ **O repositório é público.** Não registre aqui, nem em commits, e-mails dos integrantes, o ref do projeto Supabase, chaves, tokens ou dados pessoais.

Para manutenção e novas features, use a skill **`mi-dev`** (`.claude/skills/mi-dev/SKILL.md`).

## Idioma e tom
- Tudo em **português (pt-BR)**: código, nomes de variáveis, commits, UI e docs.
- Os textos de interface seguem a voz da banda: frases curtas, "a gente", "pra", nada de jargão corporativo. Exemplo de estado vazio: "Nenhuma ideia ainda. Cola um link aí."
- Commits: `tipo(escopo): descrição` (feat, fix, ci, chore…), terminando com a linha `Co-Authored-By` do Claude.

## Stack
- **Front:** Vite 8, React 19, TypeScript 7 (`tsc -b`), Tailwind v4 (`@tailwindcss/vite`, tokens em `src/index.css`), TanStack Query, React Router 7, dnd-kit, date-fns (pt-BR), lucide-react, vite-plugin-pwa.
- **Calendário:** **FullCalendar v7**. Os plugins vêm de subcaminhos (`@fullcalendar/react/daygrid` etc.); não instale os pacotes `@fullcalendar/*` da v6. Cores de evento: `color` e `contrastColor`.
- **Backend:** Supabase (Postgres, Auth, RLS, Realtime). O cliente é **sem tipos gerados**: as interfaces ficam à mão em `src/lib/tipos.ts`.
- **Hospedagem:** Vercel (SPA + funções em `api/`). Em `npm run dev`, o plugin `apiLocal` do `vite.config.ts` serve as `api/*.ts`.
- **Gerenciador:** **npm** (o pnpm/corepack desta máquina está quebrado). Node 22. Docker via **OrbStack** (`open -a OrbStack`).

## Mapa do código
```
supabase/migrations/        schema, RLS, triggers (numeradas 2026120200000N_*.sql)
supabase/seed.sql           dados de exemplo locais (e-mails fictícios @exemplo.com)
api/agenda.ics.ts           feed .ics (token secreto da tabela config, service key)
api/previa.ts               prévia de links: capa (baixada e guardada no bucket "miniaturas"), título, autor e player;
                            aceita login do app (JWT) ou token do Atalho; lote pras antigas
api/captura.ts              captura pelo Atalho do iPhone (GET sugere título, POST cria ideia + referência;
                            Bearer = token pessoal de `tokens_captura`; autocontido de propósito).
                            Vídeo: `preparar_video` → PUT no endereço assinado → POST { video, url? }
api/analisar.ts             despachante do agente: põe na fila (`analises`) e acorda a tarefa do GitHub
scripts/analisar.mjs        o agente: baixa o vídeo, chama o Gemini, confere e grava (roda no Actions)
.github/workflows/analisar.yml  tarefa do agente (workflow_dispatch + varredura de hora em hora)
src/lib/                    supabase.ts, auth.tsx (sessão, recuperação, erroAuth), dados.ts (hooks
                            TanStack + realtime), tipos.ts, constantes.ts (rótulos, enums), datas.ts
src/components/             Layout (sidebar/tab bar/+), Kanban genérico, TituloMisturado, ui/ (Botao,
                            Campo, GrupoCampo, Modal, Chip, Avatar, Selecao, Alternador, Vazio)
src/features/               inicio, agenda (+EncontroPage com roteiro de gravação), demandas,
                            conteudo (Captura rápida, Referencias, detalhe), galerias (painéis de referência),
                            estrategia, auth (Login), config (Ajustes)
scripts/testar-banco.mjs    testes de RLS/triggers contra o Supabase local
scripts/link-acesso.mjs     admin: gera link de login sem e-mail (usa .env.production.local)
.github/workflows/deploy.yml CI/CD
```

## Modelo de dados e regras
- **Tabelas:** `membros`, `encontros`, `demandas`, `conteudos`, `referencias` (de um conteúdo ou de uma galeria), `galerias`, `config` (só `ics_token`, sem acesso pelo front; o front usa a RPC `ics_token()`) `tokens_captura` (um token por integrante, também fechada; o front usa as RPCs `meu_token_captura()` e `gerar_token_captura()`) `demanda_notas` (a ata das demandas), `publicacoes` (conteúdo × rede), `metas_conteudo` (meta de posts por semana em cada rede), `metas_gerais` (uma linha: `dias_com_post_por_semana`, 0 a 7) `stories` (registro leve de "Postei story") `anexos` (material do conteúdo: link ou imagem enviada) e o guia do menu Estratégia (`estrategia_secoes` + `estrategia_historico`, `formatos_tecnicos`, `exportacao_presets`).
- **Acesso (RLS):** só quem está em `membros` com `user_id` ligado lê e escreve (função `eh_membro()`). Cada integrante edita só o próprio perfil.
- **Login:** e-mail + senha (mínimo 8 caracteres).
  - O **cadastro só aceita e-mails que já estão em `membros`**: o trigger `so_membros_cadastram` em `auth.users` lança `email_nao_autorizado`.
  - O vínculo login ↔ integrante é automático nos dois sentidos (`ligar_membro` e `ligar_usuario_existente`).
  - O e-mail só serve para recuperar a senha (evento `PASSWORD_RECOVERY` → tela `RedefinirSenha`).
- **Conteúdo:**
  - `formato` é **o que a peça é**: `video_curto`, `video_longo`, `carrossel`, `foto`, `story` ou `outro` (enum `formato_peca`), com escolha única.
  - `redes` é **onde ela sai**: `instagram`, `tiktok`, `youtube` (array), com pelo menos uma marcada.
  - Não misturar os dois: Reels/TikTok são redes, não formatos.
- **Publicações (uma por rede):**
  - `publicacoes`: `data_planejada`, `publicada_em`, `link` e `status` (`planejada`, `publicada`, `pulada`). As colunas antigas `conteudos.data_publicacao`/`link_publicado` ficaram só por compatibilidade: **não use no front**.
  - Triggers: marcar/desmarcar rede em `conteudos.redes` cria/apaga a publicação (a que já saiu nunca é apagada); `publicada` sem data ganha hoje; todas no ar ou puladas (com ao menos uma no ar) põem o conteúdo em `publicada`, e uma voltando pra `planejada` devolve o conteúdo pra `gravada`; arrastar o conteúdo pra "Publicada" no pipeline publica todas as planejadas.
  - O trigger que recalcula o status trava a linha do conteúdo (`for update`) antes de contar: sem isso, duas redes mudando ao mesmo tempo não publicavam o conteúdo (há teste disso no `test:db`).
  - Front: `src/lib/publicacoes.ts` (`publicacoesAtivas` ignora descartados e puladas, `diaDaPublicacao`, `proximaData`); editor em `conteudo/Publicacoes.tsx` (salva sozinho).
  - Metas começam em 1 por semana em cada rede.
- **Cronograma** (aba em Conteúdo, `conteudo/Cronograma.tsx`, carregado sob demanda):
  - Desktop (≥1024px): FullCalendar só de conteúdo (semana começa na segunda), arrastar evento planejado muda `data_planejada`; gaveta "Sem data" (publicações planejadas sem dia, de conteúdos aprovados/no roteiro/gravados/em edição) usa o `Draggable` da v7 + callback `drop`; gravações como evento de fundo; painel "Semanas na tela".
  - Celular: lista por semana (segunda a domingo) + "Definir data" na gaveta.
  - Cobertura da semana (`coberturaDaSemana` em `lib/publicacoes.ts`): `ok` (saiu ≥ meta), `planejado` (só fecha se o planejado sair), `falta`. Semana passada não conta planejado. Usa **todos** os conteúdos (os filtros da tela não mudam a meta). Chips em `conteudo/Cobertura.tsx` (fora do Cronograma pra não puxar o FullCalendar).
- **Prévias (capas das referências e dos posts)** — `api/previa.ts`:
  - O **oEmbed do TikTok não devolve mais título nem capa** (só player `/player/v1/<id>` e o id). TikTok e Instagram só entregam a imagem (`og:image`) pra robô de prévia de link, então o pedido usa o user-agent do robô do Facebook (combinado com a banda: frágil e contra os termos deles; plano B = "Trocar capa" com print).
  - A capa é **baixada e guardada** no bucket público `miniaturas` (`ref/<id>/`, `pub/<id>/`, e `capas/` pro print manual) — os links do TikTok/Insta são assinados e vencem. `referencias.embed_url` guarda o player do "Ver aqui"; `miniatura_status` = `ok` / `falhou`.
  - Referência nova (tela, Android, Atalho) já pede a capa; `captura.ts` chama a `previa` por HTTP (funções da Vercel ficam sem import entre si). Ajustes → "Atualizar miniaturas" processa as antigas em lotes de 4; "Tentar de novo as que falharam" zera o `falhou`.
- **Menu Estratégia** (`features/estrategia/`, rotas `/estrategia` e `/estrategia/:aba`): o guia de cada rede. Abas Geral · Instagram · TikTok · YouTube.
  - Navegação: a barra de baixo do celular tem os 5 menus (Início, Agenda, Demandas, Conteúdo, Estratégia); **Ajustes virou a engrenagem no `Cabecalho`** (só no celular; no computador segue na barra lateral).
  - Seções de texto (`SecaoEditavel`): campos em JSON (markdown), "Editar" com **trava de conflito** (salva com `.eq('updated_at', base)`; se ninguém casou, é `ConflitoEdicao`), histórico (`estrategia_historico`, gravado por trigger) e "Restaurar". `sugestao = true` até a primeira edição.
  - Formatos técnicos (tabela editável; no celular vira cartões) e exportação por programa (CapCut, DaVinci Resolve, FilmCraft — o da suíte do PhotoCraft) com "Copiar". Especificações **conferidas em 03/12/2026** nas ajudas oficiais; zonas seguras de posts orgânicos não são publicadas pelas redes (os números vêm de guias de anúncio/medições — está dito nas observações).
  - Conteúdo → **"Como exportar"** (`conteudo/ComoExportar.tsx`): pelo formato + redes marcadas, junta a especificação de cada rede, a capa/thumbnail que combina (mapeada pelo nome em `EXTRAS`) e o preset do tipo de vídeo.
  - Texto formatado: `components/Markdown.tsx` (`react-markdown` + `remark-gfm`, sem HTML) e estilos `.md` no `index.css`.
  - O que a banda escreve fica **só no banco**; a migration só traz conteúdo genérico/público.
- **Galerias de referência** (`features/galerias/`, rotas `/galerias` e `/galerias/:id`; menu próprio entre Conteúdo e Estratégia): painel de referências por projeto (ensaio de fotos, clipe, gravação).
  - `galerias`: `titulo`, `tipo` (`fotos`, `clipe`, `gravacao`, `outro`), `briefing`, `encontro_id`/`conteudo_id` (opcionais), `capa_ref_id`. Um encontro pode ter várias galerias; cada galeria, um encontro.
  - Tela do encontro (`ReferenciasDoEncontro`): sem galeria, convite "Tem referência pra esse dia?"; "+ Nova galeria" cria já ligada (nome do encontro; tipo Gravação → `gravacao`, o resto → `fotos`) e abre; "Ligar galeria" escolhe uma existente (se estava em outro encontro, passa pra esse); ✕ desliga. Tela do conteúdo: só mostra (`GaleriasLigadas`).
  - A referência é **de um conteúdo OU de uma galeria** (`referencia_de_um_lugar`) e é **link OU imagem enviada** (`referencia_link_ou_arquivo`; imagem em `anexos/galerias/<id>/`, lida por link temporário). `etiquetas text[]` (sugestões por tipo em `TIPOS_GALERIA`, mais as livres) com filtro por chip; com filtro ligado, o que entra já sai etiquetado.
  - **Duas ligações entre as tabelas** (`referencias.galeria_id` e `galerias.capa_ref_id`): o select precisa dizer qual (`COM_REFERENCIAS` em `dados.ts`), senão o PostgREST recusa ("more than one relationship").
  - Referência de galeria **não** aciona o agente. Excluir a galeria apaga as imagens do Storage pelo app (`useExcluirGaleria`); excluir uma referência enviada também (`useExcluirReferencia` recebe a referência).
  - Prévia (`api/previa.ts`): Pinterest (og:image, `pin.it` redireciona; a imagem genérica de compartilhar é ignorada), Vimeo (oEmbed + player) e **qualquer site** (og:image/título, tentando como navegador e depois como robô). É melhor esforço: Wikipedia e outros grandes recusam (429/403) e aí sobra "Pôr imagem (print)".
  - Tela: grade em colunas (proporção real), Ctrl+V de print ou link em qualquer lugar da página, arrastar imagens, tela cheia com ← → (player ou imagem, nota, etiquetas, "Usar como capa", "Trocar imagem" em 1400px).
  - **Link público de visualização** (`/g/<código>`, sem login, só leitura): `galerias.link_publico` (código aleatório de 24 caracteres gerado pelo app, `novoCodigoPublico`; o banco exige ≥ 20) e `compartilhada_em`. Bloco "Link pra ver" na galeria: criar, copiar, mandar (`navigator.share`), abrir, "Gerar link novo" (o antigo para na hora) e "Parar de compartilhar" (volta a null).
    - Quem lê é `api/galeria-publica.ts` (service key): entrega só título, tipo, conceito, encontro (nome e data), notas, etiquetas, player e imagem — **nada** de integrantes, criado_por ou conteúdo ligado. Imagem enviada sai com link temporário de 2 h (a página renova a cada 90 min). Link inválido = 404 "Esse link não vale mais.". `no-store` + `noindex`.
    - A tabela segue fechada pra quem não tem login (há teste). Rota `g/:token` fica **antes** do portão de login no `App.tsx` e é carregada sob demanda (`GaleriaPublicaPage`). O visor de tela cheia é o `Visor` (mídia + painel); o do app (`VerReferencia`) põe a edição no painel, o público só nota e etiquetas.
    - A prévia do link no WhatsApp ainda é a genérica do app (SPA): pra mostrar nome e capa, precisaria a Vercel servir `/g/*` por uma função com as meta tags.
  - Barra do celular com **6 menus** (`grid-cols-6`, letra 8.5px e tracking menor). Se entrar um 7º, precisa repensar.
  - Pendente: mandar pra galeria pelo compartilhar do celular (Atalho/Android) e reordenar arrastando.
- **Tailwind v4**: `@apply` não aceita classe própria (`.rotulo`, `.card`…) — só utilitários. Em CSS novo, repita os utilitários.
- **Realtime**: um canal por tabela (`TABELAS_REALTIME` em `lib/dados.ts`). **Toda tabela assinada precisa estar na publicação `supabase_realtime`** — se faltar uma, o Supabase recusa a assinatura (antes, com canal único, isso derrubou o realtime do app inteiro: aconteceu com `metas_conteudo`). Ao criar tabela nova com realtime: `alter publication supabase_realtime add table …` na migration **e** a entrada em `TABELAS_REALTIME`.
- **Material (anexos)** — referência é inspiração; anexo é o que é da banda:
  - `anexos`: **ou** `url` **ou** `arquivo_path` (check no banco), `tipo` (`bruto`, `corte`, `final`, `capa`, `legenda`, `imagem`, `outro`), `nome`, `tamanho_bytes`.
  - Imagens: bucket **privado** `anexos` (só imagem, até 5 MB, caminho `conteudos/<id>/<uuid>.webp`), lidas por link temporário (`useLinksAssinados`, 1 h, renova sozinho). O app reduz antes de enviar (`lib/imagens.ts`: máx. 1600px, WebP ou JPEG onde não houver WebP; GIF vai como está).
  - O Supabase **bloqueia apagar arquivo do Storage via SQL** (`protect_objects_delete`): quem apaga é o app, pela API do Storage — `useExcluirAnexo` (arquivo antes da linha) e `useExcluirConteudo` (lista e apaga a pasta do conteúdo antes de excluir).
  - Roteiro (`CampoRoteiro` em `conteudo/Material.tsx`): Ctrl+V ou arrastar imagem envia (texto colado continua normal); botão "Imagem" pro celular; galeria embaixo do campo com tela cheia. O campo não fica dentro de `<label>` (tem botão).
  - Links: `lib/links.ts` reconhece Drive (ID do arquivo, pasta), Docs, Dropbox, WeTransfer, iCloud, Frame.io, Canva. Drive: miniatura (`drive.google.com/thumbnail`) e "Ver aqui" (`/file/d/<id>/preview` em janela), que só funcionam com o arquivo em "Qualquer pessoa com o link".
  - Cards mostram clipe com a contagem e "Final"; Ajustes mostra o espaço usado (soma de `tamanho_bytes`, plano gratuito = 1 GB).
- **Presença diária** (a meta principal: "todo dia as pessoas precisam ver a gente"):
  - O dia conta se saiu pelo menos 1 publicação (qualquer rede, conteúdo não descartado, não pulada) **ou** teve story. Funções em `lib/publicacoes.ts`: `mapaDeDias`, `estadoDoDia` (post / story / planejado / vazio / futuro), `presencaDaSemana`, `sequencia` (hoje vazio não quebra; conta a partir de ontem) e `diasSemNada`.
  - `stories`: "Postei story" com um toque (Instagram ou TikTok), `dia` padrão = hoje em Brasília, fora do pipeline; cada um desfaz só o próprio. Hooks `useStories` (últimos 120 dias), `useRegistrarStory`, `useDesfazerStory`.
  - Telas: card **"Hoje"** no topo do Início (`inicio/CardHoje.tsx`, alerta se nada saiu; depois das 18h "Hoje ainda ninguém postou"), "Presença essa semana" no topo do Ritmo (7 bolinhas, x/meta, sequência, próximos dias sem nada), dias vazios em alerta no Cronograma (evento de fundo com `className: 'dia-sem-nada'` — na v7 é `className`, não `classNames`) e "Nada pra esse dia ainda" na lista do celular. Componentes em `conteudo/Presenca.tsx`.
  - Ajustes: "Presença: dias com post por semana" (padrão 7).
- **Ritmo** (`conteudo/Ritmo.tsx`, no topo do Cronograma; métricas abertas por padrão só no desktop):
  - essa semana por rede (saiu/meta + planejadas), próximas 4 semanas (✓ ↗ !), estoque (planejadas de conteúdos gravados/em edição ÷ meta = semanas; aviso "Hora de marcar gravação" abaixo de 2), pontualidade nas últimas 8 semanas (no dia / atrasou / não saiu) e o mês (ideias novas → no ar, foto atual das etapas, média de dias da ideia ao primeiro post).
  - **Sem histórico de status**: o app não guarda quando o conteúdo mudou de etapa, então o funil é a foto de agora. Se quiserem funil de verdade, precisa de uma tabela de histórico.
  - Início: card "Ritmo da semana" (só aparece com conteúdos e metas carregados, senão mostraria "falta" à toa). Ajustes: "Metas de posts" (− / +, 0 a 14 por semana).
- **Agente de análise (Gemini)** — `analises` é a fila **e** o resultado (`na_fila` → `analisando` → `pronta` / `parcial` / `falhou`; `modo` = `video`, `youtube`, `legenda_capa` ou `texto`; `origem_video` mede quanto o Insta falha):
  - **Entrada:** o gatilho `enfileirar_analise` (em `referencias`) põe na fila a **primeira referência de uma ideia criada há até 10 min**. Link acrescentado em conteúdo antigo não dispara; pra isso tem "Analisar"/"Analisar de novo". Uma pendente por conteúdo (índice único). Só o servidor escreve (a banda só lê; RLS).
  - **Despacho:** `criarReferencia` (app) e `api/captura.ts` chamam `/api/analisar`, que aciona o `workflow_dispatch` com `GITHUB_TOKEN_ANALISE` (Vercel). Sem o token, fica na fila e a varredura de hora em hora pega.
  - **A tarefa** (`scripts/analisar.mjs`): material na ordem vídeo enviado (bucket privado `videos`, até 50 MB) → link do YouTube direto pro Gemini → yt-dlp (3 tentativas) → serviço pago (`APIFY_TOKEN`/`APIFY_ATOR`, desligado) → legenda + capa (`parcial`) → só o texto da ideia. Manda o guia de Estratégia junto, resposta em JSON com esquema fixo, **confere** (valores fora das listas do app são descartados; `sem_gravacao` sozinho) e grava. Apaga o vídeo enviado quando dá certo (se falhar, fica pro "Tentar de novo").
  - **Nunca sobrescreve:** preenche sozinho só título "Ideia sem título", roteiro vazio e "Como gravar" intocado (sem situação marcada) — lista em `aplicados`. O resto é "Aplicar" no cartão `SugestoesAgente` (`conteudo/Analise.tsx`); "Juntar ao roteiro" acrescenta no fim.
  - **Rascunho da página do conteúdo:** adota mudanças vindas de fora nos campos que a pessoa não mexeu (`CAMPOS_DO_RASCUNHO`). Sem isso, salvar o rascunho apagava o roteiro que o agente preencheu.
  - ⚠️ **Repo público = log do Actions público:** o script só imprime o número da análise; erros vão pro banco. yt-dlp roda com `--quiet` e sem saída.
  - Teste local sem Gemini: `ANALISE_FALSA=1 node --env-file=.env.local scripts/analisar.mjs` (resposta de exemplo; Instagram simula falha de download).
  - **Configuração:** GitHub → environment `PRD`: segredos `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` (opcional: variável `GEMINI_MODEL`, padrão `gemini-flash-latest`). Vercel: `GITHUB_TOKEN_ANALISE` (token fine-grained só deste repo, permissão *Actions: read and write*).
- **Status do conteúdo:** ideia → aprovada → agendada (rótulo **"No roteiro"**) → gravada → em_edicao → publicada (ou descartada).
  - Um trigger põe em `agendada` ao ligar a um encontro de gravação (`encontro_id`), e volta para `aprovada` ao tirar.
  - A ordem no roteiro fica em `ordem_gravacao`.
  - **Roteiro pronto** (`roteiro_pronto`, `roteiro_pronto_em`, `roteiro_pronto_por`; trigger preenche/limpa): check **manual** na tela do conteúdo (`CheckRoteiroPronto`, salva na hora; editar o texto não desmarca). Tag `TagRoteiro`: "Roteiro ✓" em qualquer etapa; "roteiro a fazer" só em Aprovada e No roteiro (e sempre no roteiro do encontro). Filtro "Roteiro" no Conteúdo; na "Puxar ideia" as prontas vêm primeiro.
  - **Como gravar** (`conteudo/ComoGravar.tsx`, salva na hora): `conteudos.precisa_apoio` (precisa de alguém filmando, não dá no tripé) e `conteudos.situacoes` (várias: `show`, `estudio`, `informal`, `individual`, `externo`; o banco confere). Tags no card (`TagsGravacao`), colunas na lista e filtros "Filmagem" e "Onde grava". `encontros.tem_apoio` = vai ter alguém filmando (interruptor na tela e no formulário; 🎥 na Agenda).
  - **"Não precisa gravar"** (`sem_gravacao` em `situacoes`: clipes, material que já existe, só edição) é **exclusivo** — o banco recusa misturar com outra situação ou com `precisa_apoio` (`conteudos_sem_gravacao_sozinho`). Tag "só edição"; não aparece na "Puxar ideia" (use `SITUACOES_DE_GRAVACAO` nos filtros do encontro).
  - "Puxar ideia" (`EscolherIdeias`) só monta quando abre e já vem filtrado: situação pelo tipo do encontro (`SITUACAO_DO_TIPO`: Ensaio → Estúdio, Show → Show, Reunião/Outro → Informal, Gravação → todos) e, se o encontro tem apoio, "precisa de apoio". Avisa (sem bloquear) ao escolher uma ideia de apoio num encontro sem apoio.
  - **Qualquer encontro pode ser usado pra gravar** (ensaio, show, reunião…): o roteiro aparece completo quando o encontro é do tipo Gravação **ou** já tem ideia ligada; senão, a tela do encontro mostra só um convite compacto ("Puxar ideia"). "Dia de gravação" no app = tipo Gravação **ou** encontro com roteiro (Cronograma, 🎬 na Agenda, card do Início). No conteúdo, o campo é "Gravar em" e lista qualquer encontro.
- **Demandas:**
  - Cada demanda tem página própria (`/demandas/:id`, `DemandaDetalhePage`): campos editáveis + **ata** (`demanda_notas`). O modal `DemandaForm` ficou só pra **criar**.
  - Ata: cada nota tem autor (`criado_por`, trigger), `encontro_id` opcional ("falado em") e `tipo` (`texto` ou `conclusao`). Só o autor edita/apaga a própria nota de texto; a nota de `conclusao` qualquer integrante apaga (ao desmarcar o check).
  - `concluida_em` (date): trigger preenche com hoje ao virar `feita` e limpa ao sair de `feita`.
  - Check na tela do encontro: RPC `marcar_demanda_no_encontro(p_demanda, p_encontro, p_feita)` (security invoker) muda status, grava a data **do encontro** e cria/tira a nota "Concluída no ensaio de dd/MM", tudo de uma vez. A tela mostra: ligadas ao encontro, concluídas no dia e "Outras em aberto" (recolhível).
  - `?encontro=<id>` na página da demanda = veio do encontro (o "voltar" leva pra lá e a nota nova já sai marcada com ele).
- **Kanban:** a ordem é `ordem` (double), e um card solto entre dois vizinhos recebe o ponto médio entre eles.
- **Datas:** `inicio`/`fim` são `timestamptz`. Prazos e publicações são `date`, então use `dataLocal()` para não pular de dia por causa do fuso.
- **Agenda (`agenda/AgendaPage.tsx` + `EncontroForm.tsx`):**
  - Formulário: mudar o início leva o fim junto, mantendo a duração (sem fim = 2h, `DURACAO_PADRAO_MS`/`ajustarFim` em `lib/datas.ts`); encontro novo já abre com fim. Fim igual ou antes do início mostra aviso e trava o Salvar (`fimValido`). Não há check no banco (só no front).
  - Arrastar no calendário (`eventDrop`/`eventResize` → `mudouNoCalendario`): encontro muda `inicio`/`fim` mantendo a duração (sem fim ganha 2h) e, na semana, estica pela borda; prazo de demanda muda `prazo`; publicação planejada muda `data_planejada` (a que já saiu fica travada). Data de dia inteiro vem do `startStr`, nunca de `toISOString()`.
  - `eventAllow` não deixa encontro virar "dia inteiro" nem prazo/publicação ganhar hora. `useSalvarEncontro` é otimista (senão o evento pisca de volta).

## Identidade visual (manual do Nathan)
- **Fonte da verdade:** `~/memorias-idoneas-identidade/GUIA-DE-IDENTIDADE.md` (skill `memorias-idoneas-designer`).
- **Paleta tradicional:** `funeral` #111314 (fundo), `diagnostico` #E8E3D1 (texto), cinzas #6F6C64 e #A9A69D. Os azuis `omissao`/`anedonia` só em usos pontuais (gravação, foco).
- **Fontes:**
  - ITC Avant Garde nos textos (Medium; Demi para rótulos em caixa alta com tracking, classe `.rotulo`);
  - títulos de seção com `TituloMisturado` (Overused Grotesk Black + 3 a 6 letras em Kodus Pixel, Grenze Gotisch, Newsreader Italic, Rosarivo ou Germania One, nunca a mesma fonte em letras vizinhas).
- **Componentes:** cards arredondados (`.card`; `.card-invertido` creme para destaque). O destaque vem da troca de fonte, não de cor.
- ⚠️ **Licença:** a ITC Avant Garde é comercial e está servida em `public/fonts`. Fica como ressalva documentada no README.

## Infra, deploy e armadilhas já resolvidas
- **Pipeline:** push na `main` → `checar` (typecheck + build) → `supabase db push` → deploy na Vercel. PR só roda a checagem.
- **Segredos do GitHub:** ficam no **environment `PRD`**, então todo job que precisa deles declara `environment: PRD`.
- **Supabase CLI** (versão fixa 3.5.0, mesma do devDependency):
  - o alvo padrão é o banco **local**, então é obrigatório `--remote="$SUPABASE_PROJECT_ID"`;
  - o login é **pelo token**, sem `--password`, porque a conexão direta é só IPv6 e os runners do GitHub não têm IPv6;
  - `db push` precisa de `--yes`.
- **Extensões no Supabase cloud** ficam no schema `extensions`: use `extensions.gen_random_bytes(...)`.
- **Vercel:**
  - o deploy é feito pela CLI no Actions; a integração Git da Vercel fica desligada (`vercel.json` → `git.deploymentEnabled: false`);
  - as variáveis do app ficam no painel da Vercel (Production): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable), `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (secret, nunca com prefixo `VITE_`).
- **Auth no Supabase cloud:** "Confirm email" desligado. Site URL e Redirect URLs (`…/**`) apontam para a URL da Vercel. O SMTP padrão manda só uns 2 e-mails por hora; um SMTP próprio (Resend) é a melhoria pendente.
- **Ordem do deploy:** as migrations rodam **antes** do front, então o front antigo fica no ar por cerca de 1 minuto. Prefira migrations compatíveis com a versão anterior; se não der, avise.
- **API do GitHub sem token:** o limite é 60 consultas por hora. Não faça polling apertado do Actions. Para saber se publicou, confira se um texto novo aparece no bundle de produção (curl na home → `assets/index-*.js` → grep).

## iPhone (sem app nativo)
- O iOS não tem `share_target`, então o iPhone usa o **Atalho "Mandar pra MI"** (app Atalhos) chamando `api/captura.ts` com o token pessoal. O passo a passo está em Ajustes → "iPhone" (`AtalhoIphone`). O Android usa o `share_target` do PWA.
- A API aceita o formato por id ou rótulo ("Vídeo curto") e as redes como lista ou texto; sem redes, usa Instagram + TikTok (o mesmo padrão da Captura rápida).
- Funções de `api/` ficam **autocontidas**: o projeto é ESM e import relativo entre funções na Vercel pede extensão, então não compartilhamos código entre elas.
- PWA no iOS: meta tags `apple-mobile-web-app-*` no `index.html` e fonte de 16px nos `.campo` em telas de toque (`index.css`) para o Safari não dar zoom. Não aplique isso a todo input/textarea: os títulos grandes (`text-3xl`) seriam encolhidos.
- Layout no celular: o `main` reserva embaixo a altura da tab bar + o botão "+". Em grid de uma coluna use `grid-cols-[minmax(0,1fr)]`; sem isso, um `<select>` com opção longa alarga a página e o celular reduz o zoom.

## Comandos
```bash
npm run db:start | db:stop | db:reset   # Supabase local (OrbStack); reset reaplica migrations + seed
npm run dev                             # http://127.0.0.1:5173 (Mailpit: :54324, Studio: :54323)
npm run typecheck && npm run build
npm run test:db                         # checagens de RLS/triggers (precisa do db local)
```
- Depois de criar ou alterar migrations: `npm run db:reset` (o `db:start` sozinho **não** reaplica).
- **Testes de UI:** Playwright (`playwright-core` + Chrome do sistema, `channel: 'chrome'`) em scripts temporários fora do repo. Para logar como usuário do seed, defina a senha pelo admin (`auth.admin.updateUserById`).
- **Layout no celular (390px), em toda mudança de tela:** além de `scrollWidth === 390`, conferir que os blocos do `main header` (título, ações, engrenagem) **não se sobrepõem** e que o subtítulo não quebra em mais de 2 linhas. O `Cabecalho` deixa o título com a largura natural (as ações descem pra linha de baixo no celular) e a engrenagem de Ajustes é `absolute` no canto — não mexer nisso sem rodar essa checagem.
- Filtros do Conteúdo no celular ficam atrás do botão "Filtros · N". Textarea que cresce com o texto: `useAlturaAutomatica` (recalcula quando a fonte carrega e quando a largura muda).

## Pendências e ideias
- SMTP próprio para a recuperação de senha.
- Decidir a licença da ITC Avant Garde (licenciar como webfont ou trocar por uma fonte livre).
- `npm audit`, code-splitting além da Agenda (o bundle principal tem cerca de 970 kB; as galerias são candidatas a carregar sob demanda).
