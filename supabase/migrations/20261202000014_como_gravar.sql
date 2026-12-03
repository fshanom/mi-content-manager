-- "Como gravar": se o conteúdo precisa de alguém filmando (não dá no tripé) e em que
-- situações dá pra gravar. O encontro marca se vai ter alguém filmando junto. Só acrescenta.

alter table conteudos
  add column precisa_apoio boolean not null default false,
  add column situacoes text[] not null default '{}'
    check (situacoes <@ array['show', 'estudio', 'informal', 'individual', 'externo']::text[]);

alter table encontros
  add column tem_apoio boolean not null default false;
