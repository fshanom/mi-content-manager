-- Acesso: só integrantes cadastrados em `membros` leem e escrevem.

create or replace function public.eh_membro()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from membros where user_id = auth.uid());
$$;

create or replace function public.membro_atual()
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from membros where user_id = auth.uid();
$$;

alter table membros enable row level security;
alter table encontros enable row level security;
alter table demandas enable row level security;
alter table conteudos enable row level security;
alter table referencias enable row level security;
alter table config enable row level security;

-- membros: integrantes leem todos e editam só o próprio perfil
create policy membros_select on membros for select to authenticated using (eh_membro());
create policy membros_update on membros for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- demais tabelas: integrantes fazem tudo
create policy encontros_all on encontros for all to authenticated using (eh_membro()) with check (eh_membro());
create policy demandas_all on demandas for all to authenticated using (eh_membro()) with check (eh_membro());
create policy conteudos_all on conteudos for all to authenticated using (eh_membro()) with check (eh_membro());
create policy referencias_all on referencias for all to authenticated using (eh_membro()) with check (eh_membro());

-- config: nenhuma policy => só service_role. O token é exposto aos membros por esta função.
create or replace function public.ics_token()
returns text
language sql stable security definer set search_path = public
as $$
  select ics_token from config where eh_membro();
$$;

revoke all on table config from anon, authenticated;
revoke execute on function public.ics_token() from anon;
