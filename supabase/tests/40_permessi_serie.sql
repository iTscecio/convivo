-- Test 0.1.4: Fatto dei turni altrui solo da amministratore, serie e traguardi.
-- Da eseguire dopo 10_, 20_ e 30_ (usa la casa di 20_turni).
\set ON_ERROR_STOP 1
\pset tuples_only on
\o /dev/null
set client_min_messages = warning;
reset role;
create temp table p (k text primary key, v text);
grant all on p to authenticated;
insert into p select 'h', id from public.households where name = 'Casa Turni';
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'TEST FALLITO: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;
set client_min_messages = notice;

-- una faccenda quotidiana tutta di Elena, iniziata 5 giorni fa
set role authenticated;
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
insert into p select 'c', public.save_chore((select v::uuid from p where k='h'), null, 'Serie', '🧽',
  (public.household_today((select v::uuid from p where k='h'))::timestamp + time '09:00') at time zone 'Europe/Rome',
  '{"freq":"daily","interval":1}', 'rotation', 'occurrence', 'round_robin', 1,
  array['e0000000-0000-0000-0000-000000000002']::uuid[]);
reset role;
-- turni passati (il generatore parte da ieri): li aggiungiamo a mano
insert into public.chore_occurrences (household_id, chore_id, scheduled_at, assignee_id)
select (select v::uuid from p where k='h'), (select v::uuid from p where k='c'),
  ((public.household_today((select v::uuid from p where k='h')) - g)::timestamp + time '09:00') at time zone 'Europe/Rome',
  'e0000000-0000-0000-0000-000000000002'
from generate_series(1, 5) g
on conflict do nothing;
set role authenticated;

insert into p select 'oggi', id from public.chore_occurrences where chore_id = (select v::uuid from p where k='c')
  and (scheduled_at at time zone 'Europe/Rome')::date = public.household_today(household_id);

-- Franco (membro) non può segnare il turno di Elena
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
do $$ begin
  update public.chore_occurrences set status = 'done' where id = (select v::uuid from p where k='oggi');
  raise exception 'TEST FALLITO: un membro ha segnato il turno di un altro';
exception when insufficient_privilege then raise notice 'ok  membro: non segna Fatto i turni degli altri';
end $$;

-- Elena segna i suoi dei giorni -5..-2 e ieri; Dario (amministratore) segna quello di oggi per lei
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
update public.chore_occurrences set status = 'done'
where chore_id = (select v::uuid from p where k='c') and (scheduled_at at time zone 'Europe/Rome')::date < public.household_today(household_id);
select pg_temp.check((select count(*) from public.chore_occurrences where chore_id = (select v::uuid from p where k='c') and status = 'done') = 5,
  'membro: segna Fatto i propri turni');
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
update public.chore_occurrences set status = 'done' where id = (select v::uuid from p where k='oggi');
select pg_temp.check((select completed_by = 'e0000000-0000-0000-0000-000000000002' from public.chore_occurrences where id = (select v::uuid from p where k='oggi')),
  'amministratore segna Fatto per un altro: resta contato a chi era assegnato');

-- serie: almeno 5 giorni di fila (oggi ha ancora un turno da fare, quindi non conta)
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
insert into p select 'st', public.get_chore_streaks((select v::uuid from p where k='h'))::text;
select pg_temp.check((select (x ->> 'best')::int >= 5 from jsonb_array_elements((select v::jsonb from p where k='st')) x
  where x ->> 'user_id' = 'e0000000-0000-0000-0000-000000000002'), 'serie: giorni di fila contati');
select pg_temp.check((select x -> 'badges' ? 'serie_3' and x -> 'badges' ? 'turni_1' from jsonb_array_elements((select v::jsonb from p where k='st')) x
  where x ->> 'user_id' = 'e0000000-0000-0000-0000-000000000002'), 'traguardi: serie di 3 e primo turno');

-- un giorno mancato interrompe la serie
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
update public.chore_occurrences set status = 'todo'
where chore_id = (select v::uuid from p where k='c') and (scheduled_at at time zone 'Europe/Rome')::date = public.household_today(household_id) - 1;
select pg_temp.check((select (x ->> 'current')::int <= 1 from jsonb_array_elements(public.get_chore_streaks((select v::uuid from p where k='h'))) x
  where x ->> 'user_id' = 'e0000000-0000-0000-0000-000000000002'), 'serie: un giorno saltato la azzera (resta al massimo oggi)');

-- casa di altri
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$ begin
  perform public.get_chore_streaks((select v::uuid from p where k='h'));
  raise exception 'TEST FALLITO: serie di un''altra casa';
exception when insufficient_privilege then raise notice 'ok  serie solo della propria casa';
end $$;
reset role;
\echo TEST PERMESSI E SERIE SUPERATI
