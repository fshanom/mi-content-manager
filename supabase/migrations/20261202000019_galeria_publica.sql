-- Link público de visualização da galeria (pro fotógrafo, diretor do clipe…). Só acrescenta.
-- O código é gerado pelo app (aleatório, 24 caracteres). Null = não compartilhada.
-- Quem lê pelo link é a função api/galeria-publica.ts (service key); a tabela continua fechada pra quem não é da banda.

alter table galerias
  add column link_publico text unique,
  add column compartilhada_em timestamptz,
  add constraint galeria_link_publico_tamanho check (link_publico is null or length(link_publico) >= 20);
