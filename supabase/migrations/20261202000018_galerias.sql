-- Galerias de referência: um painel de referências por projeto (ensaio de fotos, clipe, gravação…).
-- A referência passa a ser de um conteúdo OU de uma galeria, e pode ser um link ou uma imagem enviada.
-- Só acrescenta/afrouxa: o front antigo continua funcionando durante o deploy.

create type tipo_galeria as enum ('fotos', 'clipe', 'gravacao', 'outro');

-- Pinterest (referência de foto) e Vimeo (clipe) ganham capa e player
alter type plataforma add value if not exists 'pinterest';
alter type plataforma add value if not exists 'vimeo';

create table galerias (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  tipo tipo_galeria not null default 'fotos',
  -- o conceito: o que a gente quer, paleta, clima (markdown)
  briefing text,
  -- o dia do ensaio/gravação e o conteúdo no pipeline (ex.: o clipe), os dois opcionais
  encontro_id uuid references encontros (id) on delete set null,
  conteudo_id uuid references conteudos (id) on delete set null,
  criado_por uuid references membros (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index galerias_encontro_idx on galerias (encontro_id);
create index galerias_conteudo_idx on galerias (conteudo_id);

create trigger galerias_criado_por before insert on galerias for each row execute function preencher_criado_por();
create trigger galerias_updated before update on galerias for each row execute function tocar_updated_at();

alter table galerias enable row level security;
create policy galerias_all on galerias for all to authenticated using (eh_membro()) with check (eh_membro());
alter publication supabase_realtime add table galerias;

/* ---------- Referências: de um conteúdo ou de uma galeria; link ou imagem ---------- */
alter table referencias
  alter column conteudo_id drop not null,
  alter column url drop not null,
  add column galeria_id uuid references galerias (id) on delete cascade,
  -- imagem enviada (bucket privado "anexos", galerias/<id>/…)
  add column arquivo_path text,
  add column tamanho_bytes bigint,
  -- luz, figurino, locação… (filtro dentro da galeria)
  add column etiquetas text[] not null default '{}',
  add constraint referencia_de_um_lugar check ((conteudo_id is null) <> (galeria_id is null)),
  add constraint referencia_link_ou_arquivo check ((url is null) <> (arquivo_path is null));
create index referencias_galeria_idx on referencias (galeria_id, created_at);

-- capa da galeria = uma das referências dela
alter table galerias add column capa_ref_id uuid references referencias (id) on delete set null;

/* ---------- Agente: só ideias (referência de galeria não entra na fila) ---------- */
create or replace function public.enfileirar_analise()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.conteudo_id is null then
    return new;
  end if;
  if exists (
    select 1 from conteudos c
    where c.id = new.conteudo_id and c.status = 'ideia' and c.created_at > now() - interval '10 minutes'
  ) and not exists (select 1 from analises a where a.conteudo_id = new.conteudo_id) then
    insert into analises (conteudo_id, referencia_id, pedido_por)
    values (new.conteudo_id, new.id, membro_atual())
    on conflict do nothing;
  end if;
  return new;
end;
$$;

/* ---------- Storage: imagens das galerias no bucket privado "anexos" ---------- */
drop policy anexos_storage_insert on storage.objects;
create policy anexos_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and public.eh_membro() and (name like 'conteudos/%' or name like 'galerias/%'));
