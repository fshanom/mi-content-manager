-- "Não precisa gravar": conteúdo feito de clipes / material que já existe / só edição.
-- Entra em `situacoes` como 'sem_gravacao' e não se mistura com as outras nem com "precisa de apoio".
-- Compatível: a lista de valores aceitos só cresce.

alter table conteudos drop constraint conteudos_situacoes_check;
alter table conteudos add constraint conteudos_situacoes_check
  check (situacoes <@ array['show', 'estudio', 'informal', 'individual', 'externo', 'sem_gravacao']::text[]);

alter table conteudos add constraint conteudos_sem_gravacao_sozinho
  check (not ('sem_gravacao' = any (situacoes)) or (cardinality(situacoes) = 1 and not precisa_apoio));
