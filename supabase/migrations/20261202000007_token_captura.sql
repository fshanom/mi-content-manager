-- Token pessoal de captura: deixa o Atalho do iPhone mandar ideias pra API (api/captura.ts)
-- sem precisar de sessão. Cada integrante tem o seu. Só a service key lê a tabela;
-- o front usa as RPCs abaixo.

create table tokens_captura (
  membro_id uuid primary key references membros (id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now()
);

alter table tokens_captura enable row level security;
revoke all on table tokens_captura from anon, authenticated;

-- Devolve o token de quem chamou (cria na primeira vez).
create or replace function public.meu_token_captura()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  m uuid := membro_atual();
  t text;
begin
  if m is null then return null; end if;
  insert into tokens_captura (membro_id) values (m) on conflict (membro_id) do nothing;
  select token into t from tokens_captura where membro_id = m;
  return t;
end;
$$;

-- Gera um token novo (o antigo para de funcionar). Usar se o token vazar.
create or replace function public.gerar_token_captura()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  m uuid := membro_atual();
  t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if m is null then return null; end if;
  insert into tokens_captura (membro_id, token) values (m, t)
  on conflict (membro_id) do update set token = excluded.token, created_at = now();
  return t;
end;
$$;

revoke execute on function public.meu_token_captura() from anon;
revoke execute on function public.gerar_token_captura() from anon;
