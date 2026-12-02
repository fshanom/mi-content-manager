-- Presença diária: "todo dia as pessoas precisam ver a gente".
-- O dia conta se saiu pelo menos 1 publicação (em qualquer rede) ou teve story.
-- Só acrescenta.

/* ---------- Meta geral (uma linha só) ---------- */
create table metas_gerais (
  id boolean primary key default true check (id),
  dias_com_post_por_semana int not null default 7 check (dias_com_post_por_semana between 0 and 7),
  updated_at timestamptz not null default now()
);
alter table metas_gerais enable row level security;
create policy metas_gerais_select on metas_gerais for select to authenticated using (eh_membro());
create policy metas_gerais_update on metas_gerais for update to authenticated using (eh_membro()) with check (eh_membro());
create trigger metas_gerais_updated before update on metas_gerais for each row execute function tocar_updated_at();
insert into metas_gerais (id, dias_com_post_por_semana) values (true, 7);

/* ---------- Stories: registro leve, fora do pipeline ---------- */
create table stories (
  id uuid primary key default gen_random_uuid(),
  dia date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  rede text not null check (rede in ('instagram', 'tiktok')),
  criado_por uuid references membros (id) on delete set null,
  created_at timestamptz not null default now()
);
create index stories_dia_idx on stories (dia);

create trigger stories_criado_por before insert on stories for each row execute function preencher_criado_por();

alter table stories enable row level security;
create policy stories_select on stories for select to authenticated using (eh_membro());
create policy stories_insert on stories for insert to authenticated with check (eh_membro() and criado_por = membro_atual());
-- desfazer: cada um apaga só o próprio registro
create policy stories_delete on stories for delete to authenticated using (eh_membro() and criado_por = membro_atual());

alter publication supabase_realtime add table metas_gerais, stories;
