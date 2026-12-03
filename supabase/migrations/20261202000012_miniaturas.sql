-- Prévias que não vencem: a capa das referências (e dos posts publicados) é baixada e
-- guardada no Storage. Também guarda o endereço do player ("Ver aqui"). Só acrescenta.

alter table referencias
  add column embed_url text,
  -- 'ok' = capa guardada no app; 'falhou' = não deu pra pegar (dá pra subir um print)
  add column miniatura_status text check (miniatura_status in ('ok', 'falhou'));

alter table publicacoes
  add column miniatura_url text,
  add column miniatura_status text check (miniatura_status in ('ok', 'falhou'));

/* ---------- Storage: bucket público (capas de posts públicos) ---------- */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('miniaturas', 'miniaturas', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- O servidor grava com a service key. Membros só enviam a capa manual ("Trocar capa") em capas/.
create policy miniaturas_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'miniaturas' and public.eh_membro() and name like 'capas/%');
create policy miniaturas_delete on storage.objects for delete to authenticated
  using (bucket_id = 'miniaturas' and public.eh_membro());

/* ---------- Correção: realtime ---------- */
-- O app assina mudanças de metas_conteudo, mas a tabela não estava na publicação: o Supabase
-- recusava a assinatura e derrubava o canal inteiro (nenhuma atualização em tempo real chegava).
alter publication supabase_realtime add table metas_conteudo;
