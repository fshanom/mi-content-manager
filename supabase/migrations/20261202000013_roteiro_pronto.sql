-- Check "Roteiro pronto": diz se a ideia já foi refinada (independe da etapa do pipeline).
-- Só manual: editar o texto depois não mexe no check. Só acrescenta.

alter table conteudos
  add column roteiro_pronto boolean not null default false,
  add column roteiro_pronto_em timestamptz,
  add column roteiro_pronto_por uuid references membros (id) on delete set null;

-- Marcou: grava quando e quem. Desmarcou: limpa.
create or replace function public.sincronizar_roteiro_pronto()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.roteiro_pronto and (tg_op = 'INSERT' or not old.roteiro_pronto) then
    new.roteiro_pronto_em = now();
    new.roteiro_pronto_por = coalesce(membro_atual(), new.roteiro_pronto_por);
  elsif not new.roteiro_pronto then
    new.roteiro_pronto_em = null;
    new.roteiro_pronto_por = null;
  end if;
  return new;
end;
$$;

create trigger conteudos_roteiro_pronto before insert or update of roteiro_pronto on conteudos
  for each row execute function sincronizar_roteiro_pronto();
