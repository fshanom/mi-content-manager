-- MI Content Manager: schema base

create extension if not exists pgcrypto with schema extensions;

create type tipo_encontro as enum ('ensaio', 'show', 'reuniao', 'gravacao', 'outro');
create type status_demanda as enum ('a_fazer', 'fazendo', 'bloqueada', 'feita');
create type prioridade as enum ('baixa', 'media', 'alta');
create type formato_conteudo as enum ('reels', 'tiktok', 'carrossel', 'story', 'post', 'youtube', 'outro');
create type status_conteudo as enum ('ideia', 'aprovada', 'agendada', 'gravada', 'em_edicao', 'publicada', 'descartada');
create type plataforma as enum ('instagram', 'tiktok', 'youtube', 'outro');

-- Integrantes da banda. user_id é ligado automaticamente quando a pessoa entra pela 1ª vez.
create table membros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  nome text not null,
  apelido text,
  email text not null unique,
  cor text not null default '#A9A69D',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table encontros (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  tipo tipo_encontro not null default 'ensaio',
  inicio timestamptz not null,
  fim timestamptz,
  local text,
  notas text,
  criado_por uuid references membros (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index encontros_inicio_idx on encontros (inicio);

create table demandas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descricao text,
  status status_demanda not null default 'a_fazer',
  prioridade prioridade not null default 'media',
  responsavel_id uuid references membros (id) on delete set null,
  prazo date,
  encontro_id uuid references encontros (id) on delete set null,
  ordem double precision not null default extract(epoch from now()),
  criado_por uuid references membros (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index demandas_status_idx on demandas (status, ordem);

create table conteudos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descricao text,
  formato formato_conteudo not null default 'reels',
  redes text[] not null default '{instagram}',
  status status_conteudo not null default 'ideia',
  responsavel_id uuid references membros (id) on delete set null,
  encontro_id uuid references encontros (id) on delete set null,
  ordem_gravacao int,
  ordem double precision not null default extract(epoch from now()),
  data_publicacao date,
  link_publicado text,
  criado_por uuid references membros (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conteudos_status_idx on conteudos (status, ordem);
create index conteudos_encontro_idx on conteudos (encontro_id, ordem_gravacao);

create table referencias (
  id uuid primary key default gen_random_uuid(),
  conteudo_id uuid not null references conteudos (id) on delete cascade,
  url text not null,
  plataforma plataforma not null default 'outro',
  titulo text,
  thumbnail_url text,
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index referencias_conteudo_idx on referencias (conteudo_id);

-- Configuração única (segredo do feed .ics). Só a service key lê.
create table config (
  id boolean primary key default true check (id),
  ics_token text not null default encode(extensions.gen_random_bytes(24), 'hex')
);
insert into config default values;
