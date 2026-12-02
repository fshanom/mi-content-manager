-- Ata das demandas (notas/comentários) e data de conclusão.
-- Só acrescenta: o front antigo continua funcionando durante o deploy.

/* ---------- Data de conclusão ---------- */
alter table demandas add column concluida_em date;

-- Demandas que já estavam feitas ganham a data da última alteração (melhor palpite).
update demandas set concluida_em = (updated_at at time zone 'America/Sao_Paulo')::date where status = 'feita';

-- Virou "feita" sem data: hoje. Saiu de "feita": limpa.
create or replace function public.sincronizar_concluida_em()
returns trigger language plpgsql as $$
begin
  if new.status = 'feita' then
    if new.concluida_em is null then
      new.concluida_em = (now() at time zone 'America/Sao_Paulo')::date;
    end if;
  else
    new.concluida_em = null;
  end if;
  return new;
end;
$$;

create trigger demandas_concluida_em before insert or update on demandas
  for each row execute function sincronizar_concluida_em();

/* ---------- Ata ---------- */
create type tipo_nota as enum ('texto', 'conclusao');

create table demanda_notas (
  id uuid primary key default gen_random_uuid(),
  demanda_id uuid not null references demandas (id) on delete cascade,
  texto text not null check (length(btrim(texto)) > 0),
  tipo tipo_nota not null default 'texto',
  -- em qual encontro isso foi falado (opcional)
  encontro_id uuid references encontros (id) on delete set null,
  criado_por uuid references membros (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index demanda_notas_demanda_idx on demanda_notas (demanda_id, created_at);
create index demanda_notas_encontro_idx on demanda_notas (encontro_id);

create trigger demanda_notas_criado_por before insert on demanda_notas for each row execute function preencher_criado_por();
create trigger demanda_notas_updated before update on demanda_notas for each row execute function tocar_updated_at();

alter table demanda_notas enable row level security;

-- Todo mundo da banda lê e escreve; cada nota fica no nome de quem escreveu.
create policy demanda_notas_select on demanda_notas for select to authenticated using (eh_membro());
create policy demanda_notas_insert on demanda_notas for insert to authenticated
  with check (eh_membro() and criado_por = membro_atual());
-- Texto: só quem escreveu edita.
create policy demanda_notas_update on demanda_notas for update to authenticated
  using (eh_membro() and criado_por = membro_atual() and tipo = 'texto')
  with check (criado_por = membro_atual() and tipo = 'texto');
-- Apaga a própria nota. A nota automática de conclusão qualquer um apaga (ao desmarcar o check).
create policy demanda_notas_delete on demanda_notas for delete to authenticated
  using (eh_membro() and (criado_por = membro_atual() or tipo = 'conclusao'));

alter publication supabase_realtime add table demanda_notas;

/* ---------- Check de concluída na tela do encontro ---------- */
-- Marca/desmarca de uma vez: status, data (a do encontro) e a nota automática na ata.
-- security invoker: valem as mesmas regras (RLS) de quem chamou.
create or replace function public.marcar_demanda_no_encontro(p_demanda uuid, p_encontro uuid, p_feita boolean)
returns demandas
language plpgsql security invoker set search_path = public
as $$
declare
  e encontros;
  d demandas;
  dia date;
  onde text;
begin
  select * into e from encontros where id = p_encontro;
  if e.id is null then raise exception 'encontro_nao_encontrado'; end if;
  dia := (e.inicio at time zone 'America/Sao_Paulo')::date;

  -- tira a nota de conclusão anterior desse encontro (evita duplicar)
  delete from demanda_notas where demanda_id = p_demanda and tipo = 'conclusao' and encontro_id = p_encontro;

  if p_feita then
    update demandas set status = 'feita', concluida_em = dia where id = p_demanda returning * into d;
    if d.id is null then raise exception 'demanda_nao_encontrada'; end if;
    onde := case e.tipo
      when 'ensaio' then 'no ensaio'
      when 'show' then 'no show'
      when 'reuniao' then 'na reunião'
      when 'gravacao' then 'na gravação'
      else 'no encontro'
    end;
    insert into demanda_notas (demanda_id, texto, tipo, encontro_id)
    values (p_demanda, 'Concluída ' || onde || ' de ' || to_char(dia, 'DD/MM'), 'conclusao', p_encontro);
  else
    update demandas set status = 'a_fazer' where id = p_demanda returning * into d;
    if d.id is null then raise exception 'demanda_nao_encontrada'; end if;
  end if;

  return d;
end;
$$;

revoke execute on function public.marcar_demanda_no_encontro(uuid, uuid, boolean) from anon;
