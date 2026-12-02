-- updated_at automático
create or replace function public.tocar_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger membros_updated before update on membros for each row execute function tocar_updated_at();
create trigger encontros_updated before update on encontros for each row execute function tocar_updated_at();
create trigger demandas_updated before update on demandas for each row execute function tocar_updated_at();
create trigger conteudos_updated before update on conteudos for each row execute function tocar_updated_at();
create trigger referencias_updated before update on referencias for each row execute function tocar_updated_at();

-- criado_por automático
create or replace function public.preencher_criado_por()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.criado_por is null then
    new.criado_por = membro_atual();
  end if;
  return new;
end;
$$;

create trigger encontros_criado_por before insert on encontros for each row execute function preencher_criado_por();
create trigger demandas_criado_por before insert on demandas for each row execute function preencher_criado_por();
create trigger conteudos_criado_por before insert on conteudos for each row execute function preencher_criado_por();

-- Ao entrar no roteiro de um dia de gravação, a ideia vira "agendada".
-- Ao sair do roteiro, volta para "aprovada" (se ainda não foi gravada).
create or replace function public.sincronizar_status_gravacao()
returns trigger language plpgsql as $$
begin
  if new.encontro_id is not null
     and new.encontro_id is distinct from old.encontro_id
     and new.status in ('ideia', 'aprovada') then
    new.status = 'agendada';
  elsif new.encontro_id is null
     and old.encontro_id is not null
     and new.status = 'agendada' then
    new.status = 'aprovada';
    new.ordem_gravacao = null;
  end if;
  return new;
end;
$$;

create trigger conteudos_status_gravacao before update on conteudos
  for each row execute function sincronizar_status_gravacao();

create or replace function public.sincronizar_status_gravacao_insert()
returns trigger language plpgsql as $$
begin
  if new.encontro_id is not null and new.status in ('ideia', 'aprovada') then
    new.status = 'agendada';
  end if;
  return new;
end;
$$;

create trigger conteudos_status_gravacao_ins before insert on conteudos
  for each row execute function sincronizar_status_gravacao_insert();

-- Liga o login (auth.users) ao integrante pelo e-mail.
create or replace function public.ligar_membro()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update membros set user_id = new.id
  where lower(email) = lower(new.email) and user_id is null;
  return new;
end;
$$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.ligar_membro();

-- Realtime
alter publication supabase_realtime add table encontros, demandas, conteudos, referencias;
