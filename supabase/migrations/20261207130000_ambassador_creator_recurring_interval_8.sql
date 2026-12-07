-- Voie Créateur : la récompense récurrente passe de tous les 4 points à tous les 8 points (2027).
-- À appliquer si 20261207120000_ambassador_creator_track.sql l'a déjà été avec l'intervalle 4.
-- Sans effet sur une base où la première migration a été appliquée après correction du seed.
-- Aucun point créateur n'étant encore accordé, aucune récompense récurrente existante n'est remise en cause.
update public.ambassador_creator_program_rules
set recurring_interval_points = 8
where effective_year = 2027
  and recurring_interval_points = 4;
