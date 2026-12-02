-- Formato passa a ser o que a peça É; onde ela sai fica só em `redes`.
-- Reels/TikTok -> vídeo curto, YouTube -> vídeo longo, Post -> foto.
create type formato_peca as enum ('video_curto', 'video_longo', 'carrossel', 'foto', 'story', 'outro');

alter table conteudos add column formato_novo formato_peca not null default 'video_curto';

update conteudos set formato_novo = case formato::text
  when 'reels' then 'video_curto'
  when 'tiktok' then 'video_curto'
  when 'youtube' then 'video_longo'
  when 'post' then 'foto'
  when 'carrossel' then 'carrossel'
  when 'story' then 'story'
  else 'outro'
end::formato_peca;

alter table conteudos drop column formato;
alter table conteudos rename column formato_novo to formato;
drop type formato_conteudo;
