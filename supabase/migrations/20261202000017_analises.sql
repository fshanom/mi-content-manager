-- Agente de análise: o Gemini assiste a referência (ou lê a ideia) e sugere formato, onde gravar,
-- se precisa de alguém filmando, redes, roteiro e textos. A tabela é a fila e o resultado ao mesmo tempo.
-- Quem escreve é o servidor (api/analisar.ts e a tarefa do GitHub, com a service key); a banda só lê.
-- Só acrescenta.

create table analises (
  id uuid primary key default gen_random_uuid(),
  conteudo_id uuid not null references conteudos (id) on delete cascade,
  referencia_id uuid references referencias (id) on delete set null,
  -- vídeo enviado (Atalho ou "Enviar vídeo"), no bucket privado "videos"; some depois da análise
  video_path text,
  status text not null default 'na_fila' check (status in ('na_fila', 'analisando', 'pronta', 'parcial', 'falhou')),
  -- com o que o agente trabalhou
  modo text check (modo in ('video', 'youtube', 'legenda_capa', 'texto')),
  -- de onde veio o vídeo (pra medir quanto o Instagram falha)
  origem_video text check (origem_video in ('arquivo', 'yt_dlp', 'servico_pago', 'youtube')),
  resultado jsonb,
  -- campos do conteúdo que o agente preencheu sozinho (estavam vazios)
  aplicados text[] not null default '{}',
  erro text,
  tentativas int not null default 0,
  modelo text,
  pedido_por uuid references membros (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index analises_conteudo_idx on analises (conteudo_id, created_at desc);
create index analises_fila_idx on analises (created_at) where status = 'na_fila';
-- no máximo uma análise pendente por conteúdo
create unique index analises_uma_pendente on analises (conteudo_id) where status in ('na_fila', 'analisando');

create trigger analises_updated before update on analises for each row execute function tocar_updated_at();

alter table analises enable row level security;
create policy analises_select on analises for select to authenticated using (eh_membro());
alter publication supabase_realtime add table analises;

/* ---------- Ideia nova com link entra na fila sozinha ---------- */
-- Só a primeira referência de uma ideia recém-criada (até 10 min): link acrescentado depois
-- num conteúdo antigo não dispara (pra isso tem o "Analisar de novo").
create or replace function public.enfileirar_analise()
returns trigger language plpgsql security definer set search_path = public as $$
begin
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
create trigger referencias_enfileirar_analise after insert on referencias
  for each row execute function enfileirar_analise();

/* ---------- Storage: vídeos pra análise (privado, temporário) ---------- */
-- 50 MB é o limite por arquivo do plano gratuito do Supabase. Um Reel de até 1 min costuma caber.
-- Sem lista de tipos: o app Atalhos nem sempre manda o content-type do vídeo (quem lê é só a tarefa).
insert into storage.buckets (id, name, public, file_size_limit)
values ('videos', 'videos', false, 52428800)
on conflict (id) do nothing;

create policy videos_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'videos' and public.eh_membro());
create policy videos_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.eh_membro() and name like 'conteudos/%');
create policy videos_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and public.eh_membro());
