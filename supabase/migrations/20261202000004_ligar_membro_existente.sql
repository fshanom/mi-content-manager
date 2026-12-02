-- Se a pessoa entrou antes de ser cadastrada em membros, liga o login existente
-- ao cadastrar (ou corrigir o e-mail de) um integrante.
create or replace function public.ligar_usuario_existente()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is null then
    select id into new.user_id from auth.users where lower(email) = lower(new.email) limit 1;
  end if;
  return new;
end;
$$;

create trigger membros_ligar_usuario before insert or update of email on membros
  for each row execute function public.ligar_usuario_existente();
