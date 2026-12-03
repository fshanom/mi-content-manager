-- Material do conteúdo: links (Drive, Dropbox…) e imagens enviadas (coladas/arrastadas no roteiro).
-- Referência = inspiração; anexo = o que é da banda. Só acrescenta.

create type tipo_anexo as enum ('bruto', 'corte', 'final', 'capa', 'legenda', 'imagem', 'outro');

create table anexos (
  id uuid primary key default gen_random_uuid(),
  conteudo_id uuid not null references conteudos (id) on delete cascade,
  -- ou é um link, ou é um arquivo no Storage (bucket "anexos")
  url text,
  arquivo_path text,
  nome text,
  tipo tipo_anexo not null default 'outro',
  tamanho_bytes bigint,
  criado_por uuid references membros (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint anexo_link_ou_arquivo check ((url is null) <> (arquivo_path is null))
);
create index anexos_conteudo_idx on anexos (conteudo_id, created_at);

create trigger anexos_criado_por before insert on anexos for each row execute function preencher_criado_por();
create trigger anexos_updated before update on anexos for each row execute function tocar_updated_at();

alter table anexos enable row level security;
create policy anexos_all on anexos for all to authenticated using (eh_membro()) with check (eh_membro());
alter publication supabase_realtime add table anexos;

/* ---------- Storage: bucket privado (material ainda não lançado) ---------- */
-- Só imagens, até 5 MB (o app reduz antes de enviar). Leitura por link temporário (signed URL).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/gif'])
on conflict (id) do nothing;

create policy anexos_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and public.eh_membro());
create policy anexos_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and public.eh_membro() and name like 'conteudos/%');
create policy anexos_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and public.eh_membro());
