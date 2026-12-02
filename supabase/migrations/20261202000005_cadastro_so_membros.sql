-- Só quem está em `membros` consegue criar conta (cadastro por e-mail + senha, sem confirmação).
create or replace function public.so_membros_cadastram()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from membros where lower(email) = lower(new.email)) then
    raise exception 'email_nao_autorizado' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger so_membros_cadastram before insert on auth.users
  for each row execute function public.so_membros_cadastram();
