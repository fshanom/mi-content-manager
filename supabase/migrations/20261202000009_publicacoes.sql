-- Publicação por rede: o mesmo conteúdo sai em dias diferentes (ou não sai) em cada rede.
-- Base pro Cronograma e pras métricas de ritmo. Só acrescenta: `data_publicacao` e
-- `link_publicado` continuam em `conteudos` (o front antigo segue funcionando no deploy).

create type status_publicacao as enum ('planejada', 'publicada', 'pulada');

create table publicacoes (
  id uuid primary key default gen_random_uuid(),
  conteudo_id uuid not null references conteudos (id) on delete cascade,
  rede text not null check (rede in ('instagram', 'tiktok', 'youtube')),
  data_planejada date,
  publicada_em date,
  link text,
  status status_publicacao not null default 'planejada',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conteudo_id, rede)
);
create index publicacoes_data_idx on publicacoes (data_planejada);
create index publicacoes_publicada_idx on publicacoes (publicada_em);

alter table publicacoes enable row level security;
create policy publicacoes_all on publicacoes for all to authenticated using (eh_membro()) with check (eh_membro());
create trigger publicacoes_updated before update on publicacoes for each row execute function tocar_updated_at();
alter publication supabase_realtime add table publicacoes;

/* ---------- Metas de frequência ---------- */
create table metas_conteudo (
  rede text primary key check (rede in ('instagram', 'tiktok', 'youtube')),
  por_semana int not null default 1 check (por_semana >= 0),
  updated_at timestamptz not null default now()
);
alter table metas_conteudo enable row level security;
create policy metas_select on metas_conteudo for select to authenticated using (eh_membro());
create policy metas_update on metas_conteudo for update to authenticated using (eh_membro()) with check (eh_membro());
create trigger metas_updated before update on metas_conteudo for each row execute function tocar_updated_at();
-- Meta combinada: pelo menos 1 por semana em cada rede.
insert into metas_conteudo (rede, por_semana) values ('instagram', 1), ('tiktok', 1), ('youtube', 1);

/* ---------- Regras ---------- */

-- Virou "publicada" sem data: hoje. Saiu de "publicada": limpa.
create or replace function public.sincronizar_publicada_em()
returns trigger language plpgsql as $$
begin
  if new.status = 'publicada' then
    if new.publicada_em is null then
      new.publicada_em = (now() at time zone 'America/Sao_Paulo')::date;
    end if;
  else
    new.publicada_em = null;
  end if;
  return new;
end;
$$;
create trigger publicacoes_publicada_em before insert or update on publicacoes
  for each row execute function sincronizar_publicada_em();

-- Marcar/desmarcar uma rede no conteúdo cria/remove a publicação.
-- O que já saiu nunca é apagado.
create or replace function public.sincronizar_publicacoes_das_redes()
returns trigger language plpgsql as $$
begin
  insert into publicacoes (conteudo_id, rede, data_planejada)
  select new.id, r, new.data_publicacao from unnest(new.redes) as r
  on conflict (conteudo_id, rede) do nothing;

  delete from publicacoes
  where conteudo_id = new.id and status <> 'publicada' and not (rede = any (new.redes));
  return null;
end;
$$;
create trigger conteudos_publicacoes_ins after insert on conteudos
  for each row execute function sincronizar_publicacoes_das_redes();
create trigger conteudos_publicacoes_upd after update of redes on conteudos
  for each row when (old.redes is distinct from new.redes) execute function sincronizar_publicacoes_das_redes();

-- O conteúdo vira "publicada" quando todas as redes saíram (ou foram puladas, com pelo menos uma no ar).
-- Se uma publicação volta pra "planejada", o conteúdo volta pra "gravada".
create or replace function public.sincronizar_status_conteudo_pelas_publicacoes()
returns trigger language plpgsql as $$
declare
  cid uuid := coalesce(new.conteudo_id, old.conteudo_id);
  total int;
  no_ar int;
  pendentes int;
begin
  -- Trava o conteúdo: duas redes mudando ao mesmo tempo rodam uma depois da outra,
  -- e a contagem abaixo (novo snapshot) já enxerga a mudança da outra transação.
  perform 1 from conteudos where id = cid for update;

  select count(*), count(*) filter (where status = 'publicada'), count(*) filter (where status = 'planejada')
    into total, no_ar, pendentes
  from publicacoes where conteudo_id = cid;

  if total > 0 and pendentes = 0 and no_ar > 0 then
    update conteudos set status = 'publicada' where id = cid and status not in ('publicada', 'descartada');
  elsif pendentes > 0 then
    update conteudos set status = 'gravada' where id = cid and status = 'publicada';
  end if;
  return null;
end;
$$;
create trigger publicacoes_status_conteudo after insert or update of status or delete on publicacoes
  for each row execute function sincronizar_status_conteudo_pelas_publicacoes();

-- Arrastar o conteúdo pra "Publicada" no pipeline = tudo que estava planejado saiu hoje.
-- (pg_trigger_depth evita o vai-e-volta com o trigger acima)
create or replace function public.publicar_tudo_ao_publicar_conteudo()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() = 1 then
    update publicacoes set status = 'publicada' where conteudo_id = new.id and status = 'planejada';
  end if;
  return null;
end;
$$;
create trigger conteudos_publicar_tudo after update of status on conteudos
  for each row when (new.status = 'publicada' and old.status is distinct from 'publicada')
  execute function publicar_tudo_ao_publicar_conteudo();

/* ---------- Dados que já existiam ---------- */
-- Cada rede marcada vira uma publicação, com a data atual. O link vai pra rede do domínio dele
-- (ou pra primeira rede, se não der pra saber).
insert into publicacoes (conteudo_id, rede, data_planejada, link, status, publicada_em)
select
  c.id,
  r.rede,
  c.data_publicacao,
  case
    when c.link_publicado is null then null
    when c.link_publicado ilike '%instagram.com%' then case when r.rede = 'instagram' then c.link_publicado end
    when c.link_publicado ilike '%tiktok.com%' then case when r.rede = 'tiktok' then c.link_publicado end
    when c.link_publicado ilike '%youtube.com%' or c.link_publicado ilike '%youtu.be%' then case when r.rede = 'youtube' then c.link_publicado end
    when r.ord = 1 then c.link_publicado
  end,
  case when c.status = 'publicada' then 'publicada'::status_publicacao else 'planejada'::status_publicacao end,
  case when c.status = 'publicada' then coalesce(c.data_publicacao, (c.updated_at at time zone 'America/Sao_Paulo')::date) end
from conteudos c
cross join lateral unnest(c.redes) with ordinality as r (rede, ord)
where r.rede in ('instagram', 'tiktok', 'youtube')
on conflict (conteudo_id, rede) do nothing;
