-- Dados de exemplo para desenvolvimento local.
-- Em produção, cadastre os e-mails reais dos três integrantes na tabela membros.
insert into membros (nome, apelido, email, cor) values
  ('Filipe Shanom', 'Filipe', 'filipe@exemplo.com', '#E8E3D1'),
  ('Gabriel Shanom', 'Gabriel', 'gabriel@exemplo.com', '#A9A69D'),
  ('Marcus Filipe Andrade', 'Marcus', 'marcus@exemplo.com', '#5D7093');

with m as (select id, apelido from membros)
insert into encontros (titulo, tipo, inicio, fim, local, notas, criado_por) values
  ('Ensaio semanal', 'ensaio', ((current_date + 2) + time '19:00') at time zone 'America/Sao_Paulo', ((current_date + 2) + time '22:00') at time zone 'America/Sao_Paulo', 'Estúdio', 'Passar o set inteiro.', (select id from m where apelido = 'Filipe')),
  ('Dia de gravação: bastidores', 'gravacao', ((current_date + 5) + time '14:00') at time zone 'America/Sao_Paulo', ((current_date + 5) + time '18:00') at time zone 'America/Sao_Paulo', 'Casa do Gabriel', 'Levar tripé e luz.', (select id from m where apelido = 'Gabriel')),
  ('Reunião de planejamento', 'reuniao', ((current_date + 8) + time '20:00') at time zone 'America/Sao_Paulo', null, 'Online', null, (select id from m where apelido = 'Filipe'));

with m as (select id, apelido from membros)
insert into demandas (titulo, status, prioridade, responsavel_id, prazo) values
  ('Confirmar a função do Marcus na legenda do carrossel', 'a_fazer', 'alta', (select id from m where apelido = 'Filipe'), current_date + 1),
  ('Revisar o set do próximo show', 'fazendo', 'media', (select id from m where apelido = 'Gabriel'), current_date + 4),
  ('Atualizar o link da bio', 'feita', 'baixa', (select id from m where apelido = 'Marcus'), current_date - 2),
  ('Orçar a luz para as gravações', 'a_fazer', 'media', (select id from m where apelido = 'Marcus'), current_date - 1);

-- Ata de exemplo
insert into demanda_notas (demanda_id, texto, criado_por, created_at, updated_at)
select d.id, n.texto, (select id from membros where apelido = n.quem), now() - n.ha, now() - n.ha
from demandas d,
  (values
    ('Marcus vai levar dois orçamentos: um de LED simples e um de luz com tripé.', 'Gabriel', interval '3 days'),
    ('Ficou combinado teto de R$ 400. Se passar, a gente aluga em vez de comprar.', 'Filipe', interval '1 day')
  ) as n (texto, quem, ha)
where d.titulo = 'Orçar a luz para as gravações';

insert into conteudos (titulo, descricao, formato, redes, status) values
  ('Como nasceu "O Que Posso Fazer?"', 'Gabriel conta de onde veio a letra. Tom investigativo.', 'video_curto', '{instagram,tiktok}', 'aprovada'),
  ('Bateria em 15 segundos', 'Trecho de bateria com corte seco no refrão.', 'video_curto', '{tiktok,instagram}', 'ideia'),
  ('Perguntas demais', 'Cada um responde uma pergunta difícil em uma frase.', 'video_curto', '{instagram}', 'ideia');

-- Como gravar (exemplos)
update conteudos set situacoes = '{estudio,informal}' where titulo like 'Como nasceu%';
update conteudos set situacoes = '{estudio}', precisa_apoio = true where titulo = 'Bateria em 15 segundos';
update conteudos set situacoes = '{informal,externo}' where titulo = 'Perguntas demais';

-- Uma ideia aprovada já com roteiro pronto (exemplo)
update conteudos set roteiro_pronto = true, roteiro_pronto_por = (select id from membros where apelido = 'Gabriel')
where titulo like 'Como nasceu%';

-- Publicações (criadas pelo trigger, uma por rede): algumas datas de exemplo
update publicacoes p set data_planejada = current_date + 3
from conteudos c where c.id = p.conteudo_id and c.titulo like 'Como nasceu%' and p.rede = 'instagram';
update publicacoes p set data_planejada = current_date + 5
from conteudos c where c.id = p.conteudo_id and c.titulo like 'Como nasceu%' and p.rede = 'tiktok';

insert into referencias (conteudo_id, url, plataforma, nota)
select id, 'https://www.instagram.com/reel/exemplo/', 'instagram', 'Gostei do enquadramento fechado.'
from conteudos where titulo = 'Bateria em 15 segundos';

-- Galeria de referências de exemplo, ligada ao ensaio (as referências entram pelo app)
insert into galerias (titulo, tipo, briefing, encontro_id, criado_por)
select 'Ensaio de fotos: capa do single', 'fotos', 'Luz dura, preto e branco, a gente parado e a cidade passando.', e.id, (select id from membros where apelido = 'Filipe')
from encontros e where e.titulo = 'Ensaio semanal';

-- os exemplos acima não são "ideias novas pra analisar": esvazia a fila que o gatilho criou
delete from analises;
