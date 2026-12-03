-- Menu "Estratégia": o guia de cada rede (o que postar, como produzir, como interagir).
-- O texto que a banda escrever fica só no banco; aqui só entram estrutura e conteúdo genérico
-- (especificações técnicas públicas, boas práticas e o resumo da identidade visual). Só acrescenta.

/* ---------- Seções de texto (estratégia, interação, guia de escolha, pilares, identidade) ---------- */
create table estrategia_secoes (
  id uuid primary key default gen_random_uuid(),
  aba text not null check (aba in ('geral', 'instagram', 'tiktok', 'youtube')),
  secao text not null,
  titulo text not null,
  -- campos da seção, em ordem: [{ "chave": "objetivo", "rotulo": "Objetivo", "texto": "…markdown…" }]
  campos jsonb not null default '[]'::jsonb,
  ordem int not null default 0,
  -- true enquanto o texto for a sugestão inicial (some quando alguém editar)
  sugestao boolean not null default false,
  editado_por uuid references membros (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (aba, secao)
);

/* Versões anteriores: cada mudança guarda o que havia antes (dá pra restaurar). */
create table estrategia_historico (
  id uuid primary key default gen_random_uuid(),
  secao_id uuid not null references estrategia_secoes (id) on delete cascade,
  campos jsonb not null,
  editado_por uuid references membros (id) on delete set null,
  editado_em timestamptz not null,
  guardado_em timestamptz not null default now()
);
create index estrategia_historico_secao_idx on estrategia_historico (secao_id, guardado_em desc);

create or replace function public.guardar_versao_estrategia()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.campos is distinct from old.campos then
    insert into estrategia_historico (secao_id, campos, editado_por, editado_em)
    values (old.id, old.campos, old.editado_por, old.updated_at);
    new.editado_por = coalesce(membro_atual(), new.editado_por);
    new.updated_at = now();
    new.sugestao = false;
  end if;
  return new;
end;
$$;
create trigger estrategia_secoes_versao before update on estrategia_secoes
  for each row execute function guardar_versao_estrategia();

/* ---------- Formatos técnicos (tabela por rede) ---------- */
create table formatos_tecnicos (
  id uuid primary key default gen_random_uuid(),
  rede text not null check (rede in ('instagram', 'tiktok', 'youtube')),
  nome text not null,
  -- liga com o formato do conteúdo no app (pro quadro "Como exportar")
  formato_app formato_peca,
  proporcao text,
  resolucao text,
  duracao text,
  fps text,
  tamanho_max text,
  zona_segura text,
  observacoes text,
  conferido_em date,
  ordem int not null default 0,
  editado_por uuid references membros (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index formatos_tecnicos_rede_idx on formatos_tecnicos (rede, ordem);

/* ---------- Exportação por programa ---------- */
create table exportacao_presets (
  id uuid primary key default gen_random_uuid(),
  programa text not null,
  tipo text not null check (tipo in ('vertical_curto', 'horizontal_longo')),
  -- caminho nos menus + valores, em markdown
  texto text not null default '',
  -- resumo de uma linha (vai pro botão "Copiar")
  resumo text not null default '',
  ordem int not null default 0,
  editado_por uuid references membros (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (programa, tipo)
);

/* ---------- quem editou / quando (tabela e presets) ---------- */
create or replace function public.marcar_edicao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.editado_por = coalesce(membro_atual(), new.editado_por);
  new.updated_at = now();
  return new;
end;
$$;
create trigger formatos_tecnicos_edicao before update on formatos_tecnicos for each row execute function marcar_edicao();
create trigger exportacao_presets_edicao before update on exportacao_presets for each row execute function marcar_edicao();
create trigger formatos_tecnicos_novo before insert on formatos_tecnicos for each row execute function marcar_edicao();

/* ---------- acesso: só a banda ---------- */
alter table estrategia_secoes enable row level security;
alter table estrategia_historico enable row level security;
alter table formatos_tecnicos enable row level security;
alter table exportacao_presets enable row level security;

create policy estrategia_secoes_select on estrategia_secoes for select to authenticated using (eh_membro());
create policy estrategia_secoes_update on estrategia_secoes for update to authenticated using (eh_membro()) with check (eh_membro());
create policy estrategia_historico_select on estrategia_historico for select to authenticated using (eh_membro());
create policy formatos_tecnicos_all on formatos_tecnicos for all to authenticated using (eh_membro()) with check (eh_membro());
create policy exportacao_presets_select on exportacao_presets for select to authenticated using (eh_membro());
create policy exportacao_presets_update on exportacao_presets for update to authenticated using (eh_membro()) with check (eh_membro());

-- realtime (toda tabela assinada no app precisa estar aqui — ver CLAUDE.md)
alter publication supabase_realtime add table estrategia_secoes, formatos_tecnicos, exportacao_presets;

/* =====================================================================
   Conteúdo inicial (genérico): especificações conferidas em 03/12/2026
   nas páginas de ajuda oficiais; sugestões marcadas como "sugestao".
   ===================================================================== */

-- helper só pra montar os campos
create or replace function pg_temp.c(chave text, rotulo text, texto text) returns jsonb language sql as $$
  select jsonb_build_object('chave', chave, 'rotulo', rotulo, 'texto', texto)
$$;

/* ---------- Geral ---------- */
insert into estrategia_secoes (aba, secao, titulo, ordem, sugestao, campos) values
('geral', 'escolha', 'Como escolher a rede', 1, true, jsonb_build_array(pg_temp.c('guia', 'Guia de decisão', $t$
- **A primeira coisa que aparece já prende?** (música forte, cara de alguém, algo acontecendo nos primeiros 2 s) → **TikTok e Reels**. Se tiver até 3 min, vale também **Shorts**.
- **É bastidor longo, processo, conversa, show inteiro?** → **YouTube (vídeo longo)**. Corta 1 ou 2 trechos pra Shorts/Reels apontando pro longo.
- **É pra quem já é fã** (aviso de show, lançamento, enquete, dia a dia)? → **Story do Instagram**.
- **Explica algo ou conta uma história em partes?** → **Carrossel** (Instagram) ou **post de fotos** (TikTok).
- **Na dúvida:** grava vertical, 1080×1920, e solta nas três redes curtas. Depois olha onde funcionou melhor.
$t$))),
('geral', 'pilares', 'Pilares de conteúdo', 2, true, jsonb_build_array(pg_temp.c('pilares', 'Pilares', $t$
- **Música**: trecho de música, ao vivo, versão diferente. O centro de tudo.
- **Processo**: composição, ensaio, gravação, como uma música nasce.
- **Bastidor**: a banda como pessoas: estrada, preparação, o que ninguém vê.
- **Ao vivo**: show, plateia, energia do palco.
- **Comunidade**: fã, comentário respondido, quem canta junto.

*Sugestão: ajustem os nomes e tirem/ponham pilares. Depois dá pra marcar o pilar de cada conteúdo e ver a distribuição.*
$t$))),
('geral', 'identidade', 'Identidade visual', 3, false, jsonb_build_array(
  pg_temp.c('tipografia', 'Tipografia', $t$
- **Textos:** ITC Avant Garde (Medium; Demi pra rótulos em caixa alta com espaçamento).
- **Títulos:** **mistura de letras**: Overused Grotesk Black + 3 a 6 letras trocadas por Kodus Pixel, Grenze Gotisch, Newsreader Italic, Rosarivo ou Germania One, **nunca a mesma fonte em letras vizinhas**.
- O destaque vem da **troca de fonte**, não de cor.
$t$),
  pg_temp.c('cores', 'Cores', $t$
- **Paleta tradicional:** Funeral da saudade **#111314** (fundo), Diagnóstico **#E8E3D1** (texto), cinzas **#6F6C64** e **#A9A69D**.
- **Azuis** (Omissão / Anedonia) só em usos pontuais.
$t$),
  pg_temp.c('regras', 'Pode e não pode', $t$
- Pode: fundo escuro, texto creme, título com mistura de letras, logos do kit oficial.
- Não pode: inventar cor nova, usar a mesma fonte em letras vizinhas no título, distorcer o selo MI.
- Fonte da verdade: o manual do Nathan (GUIA-DE-IDENTIDADE.md).
$t$)));

/* ---------- Estratégia e interação por rede (sugestões) ---------- */
insert into estrategia_secoes (aba, secao, titulo, ordem, sugestao, campos) values
('instagram', 'estrategia', 'Estratégia', 1, true, jsonb_build_array(
  pg_temp.c('objetivo', 'Objetivo', 'Ser a **vitrine** da banda: quem descobre a gente em outro lugar vem aqui conferir. Manter quem já é fã por perto (Stories).'),
  pg_temp.c('publico', 'Público', 'Quem já conhece ou foi a um show; amigos de amigos; público da cena local.'),
  pg_temp.c('priorizar', 'O que priorizar', $t$
- **Reels** com música nos primeiros segundos (alcance).
- **Carrossel** pra lançamento, show e histórias em partes (salvamentos).
- **Stories** todo dia: bastidor rápido, enquete, contagem regressiva, repost de quem marcou a gente.
$t$),
  pg_temp.c('tom', 'Tom e linguagem', 'O da banda: frases curtas, "a gente", "pra", nada de jargão. Legenda curta + pergunta pra puxar comentário.'),
  pg_temp.c('evitar', 'O que evitar', $t$
- Vídeo horizontal no Reels (fica pequeno).
- Texto embaixo ou nas bordas (a interface cobre; ver zona segura).
- Reels com mais de 3 min: não é recomendado pra quem não segue a gente.
$t$),
  pg_temp.c('referencias', 'Referências', '- (colem aqui perfis e posts que inspiram, com link)')
)),
('instagram', 'interacao', 'Como interagir', 2, true, jsonb_build_array(
  pg_temp.c('antes', 'Antes de postar', $t$
- [ ] Capa escolhida (título e rosto no miolo: a grade corta em 3:4)
- [ ] Legenda curta com pergunta ou chamada
- [ ] Marcar quem aparece / local / collab, se for o caso
- [ ] Conferir "upload na mais alta qualidade" ligado (Configurações › Mídia)
$t$),
  pg_temp.c('na_hora', 'Na hora', $t$
- [ ] Compartilhar no Story logo depois de postar
- [ ] Fixar um comentário da banda puxando conversa
$t$),
  pg_temp.c('depois', 'Depois', $t$
- [ ] Responder os comentários nas primeiras horas
- [ ] Repostar nos Stories quem marcou a gente
- [ ] Anotar no app o link do post (Onde e quando sai → Saiu)
$t$)
)),
('tiktok', 'estrategia', 'Estratégia', 1, true, jsonb_build_array(
  pg_temp.c('objetivo', 'Objetivo', '**Descoberta**: chegar em quem nunca ouviu a gente.'),
  pg_temp.c('publico', 'Público', 'Gente nova, que cai no vídeo pelo som ou pela situação, não pelo nome da banda.'),
  pg_temp.c('priorizar', 'O que priorizar', $t$
- Gancho nos **primeiros 2 s** (trecho mais forte da música, situação inusitada).
- Formatos que o TikTok gosta: trend com o nosso som, "por trás da música", reação, ao vivo cru.
- **Post de fotos** (até 35) pra bastidor e história.
$t$),
  pg_temp.c('tom', 'Tom e linguagem', 'Mais solto e direto que no Instagram. Texto na tela curto; legenda com 1 ou 2 palavras-chave do assunto.'),
  pg_temp.c('evitar', 'O que evitar', $t$
- Começo lento ou com logo.
- Texto na parte de baixo e na coluna da direita (botões).
- Marca d'água de outra rede.
$t$),
  pg_temp.c('referencias', 'Referências', '- (colem aqui perfis e vídeos que inspiram, com link)')
)),
('tiktok', 'interacao', 'Como interagir', 2, true, jsonb_build_array(
  pg_temp.c('antes', 'Antes de postar', $t$
- [ ] Capa escolhida ("Editar capa")
- [ ] Legenda com palavra-chave + pergunta
- [ ] Som certo (o nosso, se for música da banda)
$t$),
  pg_temp.c('na_hora', 'Na hora', $t$
- [ ] Ficar por perto na primeira hora pra responder
- [ ] Fixar comentário
$t$),
  pg_temp.c('depois', 'Depois', $t$
- [ ] Responder comentário **com vídeo** quando der (vira conteúdo novo)
- [ ] Usar o melhor comentário como gancho do próximo
- [ ] Anotar no app o link do post
$t$)
)),
('youtube', 'estrategia', 'Estratégia', 1, true, jsonb_build_array(
  pg_temp.c('objetivo_shorts', 'Objetivo · Shorts', '**Descoberta** dentro do YouTube, apontando pros vídeos longos e pro canal.'),
  pg_temp.c('objetivo_longos', 'Objetivo · Vídeos longos', '**Aprofundar** com quem já é fã: show inteiro, processo, conversa, clipe.'),
  pg_temp.c('publico', 'Público', 'Quem quer ouvir com calma e quem pesquisa a banda depois de descobrir em outra rede.'),
  pg_temp.c('priorizar_shorts', 'O que priorizar · Shorts', $t$
- O mesmo vertical do Reels/TikTok (até **3 min**).
- Trechos que levam a um vídeo longo (link do vídeo relacionado).
$t$),
  pg_temp.c('priorizar_longos', 'O que priorizar · Vídeos longos', $t$
- Show/ensaio inteiro, "making of" de música, conversa da banda.
- Thumbnail forte e título que dá vontade de clicar (sem mentir).
$t$),
  pg_temp.c('tom', 'Tom e linguagem', 'Pode ser mais longo e explicado; título e descrição com o nome da música e da banda (o YouTube é busca).'),
  pg_temp.c('evitar', 'O que evitar', $t$
- **Short com mais de 1 min com música reivindicada (Content ID) fica bloqueado no mundo todo.**
- Vídeo longo sem capítulos e sem tela final.
$t$),
  pg_temp.c('referencias', 'Referências', '- (colem aqui canais e vídeos que inspiram, com link)')
)),
('youtube', 'interacao', 'Como interagir', 2, true, jsonb_build_array(
  pg_temp.c('antes', 'Antes de postar', $t$
- [ ] Vídeo longo: thumbnail (3840×2160), título com o nome da música, descrição com links e **capítulos**
- [ ] Short: ligar ao vídeo relacionado
- [ ] Tela final e cards apontando pra outro vídeo/playlist
$t$),
  pg_temp.c('na_hora', 'Na hora', $t$
- [ ] Comentário fixado da banda (com link pro Short/longo relacionado)
- [ ] Divulgar nos Stories e na comunidade do canal
$t$),
  pg_temp.c('depois', 'Depois', $t$
- [ ] Responder comentários (o YouTube mostra quem respondeu: vira conversa)
- [ ] Colocar o vídeo numa playlist
- [ ] Anotar no app o link
$t$)
));

/* ---------- Formatos técnicos (conferido em 03/12/2026) ---------- */
insert into formatos_tecnicos (rede, nome, formato_app, proporcao, resolucao, duracao, fps, tamanho_max, zona_segura, observacoes, conferido_em, ordem) values
('instagram', 'Reels', 'video_curto', '9:16 (aceita de 1,91:1 a 9:16)', '1080×1920 (mín. 720 px)', 'até 20 min; acima de 3 min não é recomendado pra quem não segue', 'mínimo 30', 'app não publica (API: 300 MB, MP4/MOV, H.264)', 'livrar 14% em cima, 35% embaixo, 6% nas laterais (guia de anúncios da Meta)', 'Ligar "upload na mais alta qualidade" (Configurações › Mídia).', '2026-12-03', 1),
('instagram', 'Capa do Reels', null, '9:16 (aparece 3:4 na grade)', '1080×1920 (oficial: 420×654)', null, null, null, 'título e rosto no miolo 1080×1440 (a grade corta ~240 px em cima e embaixo)', 'Segundo a ajuda oficial, não dá pra trocar a capa depois de publicar.', '2026-12-03', 2),
('instagram', 'Foto do feed', 'foto', '3:4 (aceita de 1,91:1 a 3:4)', '1080×1440', null, null, 'app não publica (JPEG/PNG, sRGB)', 'na grade aparece 3:4: 1080×1440 aparece inteira', 'Agendadores/API só aceitam até 4:5 (1080×1350): post 3:4 sem corte só pelo app.', '2026-12-03', 3),
('instagram', 'Carrossel', 'carrossel', 'mesma pra todos os itens (3:4 recomendado)', '1080×1440', 'até 20 itens (fotos e vídeos)', null, null, 'igual à foto do feed', 'Depois de publicar dá pra reordenar e tirar, não pra adicionar. Música só em carrossel só de fotos.', '2026-12-03', 4),
('instagram', 'Story', 'story', '9:16', '1080×1920', 'vídeo até 60 s por clipe (mais longo vira vários)', '30', 'app não publica', 'livrar 14% em cima e 35% embaixo, 6% nas laterais', null, '2026-12-03', 5),
('tiktok', 'Vídeo', 'video_curto', '9:16 (16:9 funciona)', '1080×1920 ou maior (mín. 720×1280)', 'até 10 min gravando no app; até 60 min enviando', 'igual à gravação (23 a 60)', 'app não publica (MP4, H.264)', '~240 px em cima, 660 px embaixo, 120 px nas laterais; da metade pra baixo, 300 px na direita (botões)', 'Medido do modelo oficial de anúncios (abr/2025). Legenda longa ocupa mais espaço embaixo.', '2026-12-03', 1),
('tiktok', 'Post de fotos', 'carrossel', 'a mesma em todas as fotos (9:16 recomendado)', '1080×1920', 'até 35 fotos', null, 'JPEG (API: 20 MB por foto; PNG não)', 'igual ao vídeo', 'Dá pra escolher a capa ("Editar capa").', '2026-12-03', 2),
('tiktok', 'Capa', null, '9:16', '1080×1920', null, null, null, 'texto no centro', 'No app é um quadro do vídeo. Tamanho oficial em px não é publicado.', '2026-12-03', 3),
('youtube', 'Shorts', 'video_curto', '9:16 (ou quadrado)', '1080×1920', 'até 3 min', 'igual à gravação', null, '~288 px em cima, 672 px embaixo, 48 px à esquerda, 192 px à direita (modelo do Google Ads)', 'Short com mais de 1 min e música reivindicada (Content ID) fica bloqueado no mundo todo.', '2026-12-03', 1),
('youtube', 'Capa do Shorts', null, '9:16', '2160×3840 (mín. 640 px de altura)', null, null, '50 MB (JPG/PNG)', 'nas listas aparece ~2:3: texto entre y≈400 e y≈1350 (em 1080×1920)', 'Capa própria só pelo YouTube Studio no computador, com conta verificada.', '2026-12-03', 2),
('youtube', 'Vídeo longo', 'video_longo', '16:9', '1920×1080 a 3840×2160', 'até 12 h (conta não verificada: 15 min)', 'igual à gravação (24 a 60)', '256 GB', null, 'H.264 High, VBR, MP4 "fast start"; bitrate SDR: 1080p 8 Mbps (30fps) / 12 Mbps (60fps); 4K 35-45 / 53-68 Mbps. Áudio AAC 48 kHz estéreo 384 kbps.', '2026-12-03', 3),
('youtube', 'Thumbnail', null, '16:9', '3840×2160 (mín. 640 px de largura; 1280×720 ainda aceito)', null, null, '50 MB no computador, 2 MB no celular (JPG/PNG)', null, 'Precisa de conta verificada.', '2026-12-03', 4);

/* ---------- Exportação por programa ---------- */
insert into exportacao_presets (programa, tipo, ordem, resumo, texto) values
('CapCut', 'vertical_curto', 1, 'MP4 · H.264 · 1080×1920 · fps da gravação (mín. 30) · bitrate Custom ~14000 kbps · AAC', $t$
**Computador:** antes de editar, **Modify** (configurações do projeto) › 9:16, 1080p, fps da gravação.
Depois **Export** (canto de cima):
- Resolution **1080p** · Format **MP4** · Codec **H.264**
- Frame rate **igual à gravação** (mínimo 30, por causa do Instagram)
- Bit rate **Custom ~14000** (ou "Higher")
- Color space **Rec.709 SDR** · Áudio **AAC**

**Celular:** toca no **"1080P ▼"** ao lado de Export › 1080p, frame rate igual à gravação, taxa de bits no máximo, **Smart HDR desligado** › Exportar.
$t$),
('CapCut', 'horizontal_longo', 2, 'MP4 · H.264 · 1920×1080 (ou 4K) · fps da gravação · bitrate 8000 (30fps) / 12000 (60fps) kbps · AAC', $t$
**Computador:** projeto em **16:9**, 1080p ou 4K.
**Export:**
- Resolution **1080p** (ou 4K se gravou em 4K) · **MP4** · **H.264**
- Frame rate igual à gravação
- Bit rate **Custom**: 1080p **8000** (30 fps) / **12000** (60 fps); 4K **40000** / **60000**
- Rec.709 SDR · AAC
$t$),
('DaVinci Resolve', 'vertical_curto', 3, 'Deliver › Custom Export · MP4 · H.264 High · 1080×1920 · Restrict to 14000 Kb/s · AAC 320', $t$
1. **File › Project Settings › Master Settings**: resolução personalizada **1080×1920** (ou só na timeline, desmarcando "Use project settings").
2. Página **Deliver** (foguete / Shift+8) › **Custom Export**.
3. Aba **Video**: Format **MP4** · Codec **H.264** · resolução e fps da timeline · Quality **Restrict to 14000 Kb/s** (é um teto) · Encoding Profile **High** · tags Rec.709.
4. Aba **Audio**: **AAC 320 kb/s** (48 kHz vem do projeto).
5. **Add to Render Queue › Render All**.

Tem também o preset pronto de TikTok no Quick Export.
$t$),
('DaVinci Resolve', 'horizontal_longo', 4, 'Deliver › preset YouTube ou Custom · MP4 · H.264 High · 1920×1080 · Restrict to 8000 (30fps) / 12000 (60fps) · AAC 320', $t$
1. Página **Deliver** › preset **YouTube** (ou Custom Export).
2. **Video**: MP4 · H.264 · resolução e fps da timeline · **Restrict to** 1080p **8000** (30 fps) / **12000** (60 fps); 4K **40000** / **60000** · Profile **High** · Rec.709.
3. **Audio**: AAC 320 kb/s.
4. **Add to Render Queue › Render All**.
$t$),
('FilmCraft', 'vertical_curto', 5, 'File › Export › Media… · preset "YouTube Shorts 1080×1920" ou "Social Vertical" · H.264 VBR 12 Mbps · fps Match Source (mín. 30) · AAC 320', $t$
**File › Export › Media…** (Cmd/Ctrl+M):
- Format **H.264** · Preset **YouTube Shorts 1080×1920** ou **Social Vertical 1080×1920** (VBR 1-pass, 12 Mbps)
- Frame Rate **Match Source** (conferir: mínimo 30) · Scaling **Fill**
- Áudio AAC 48 kHz estéreo 320 kbps
- **Export**

Tem presets de TikTok (10 Mbps) e Instagram Reels (8 Mbps) também, com áudio normalizado em −14 LUFS.
*O FilmCraft está em alpha: os nomes dos menus podem mudar.*
$t$),
('FilmCraft', 'horizontal_longo', 6, 'File › Export › Media… · preset "YouTube 1080p Full HD" (VBR 16 Mbps) ou "YouTube 2160p 4K" · AAC 320', $t$
**File › Export › Media…**:
- Format **H.264** · Preset **YouTube 1080p Full HD** (16 Mbps) ou **YouTube 2160p 4K** (45 Mbps)
- Frame Rate **Match Source**
- Áudio AAC 48 kHz estéreo 320 kbps
- **Export**
$t$);
