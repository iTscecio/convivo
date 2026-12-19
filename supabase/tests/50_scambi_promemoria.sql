-- Test 0.1.5: scambi di turni e promemoria. Da eseguire dopo 10_…40_.
\set ON_ERROR_STOP 1
\pset tuples_only on
\o /dev/null
set client_min_messages = warning;
reset role;
create temp table w (k text primary key, v text);
grant all on w to authenticated;
insert into w select 'h', id from public.households where name = 'Casa Turni';
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'TEST FALLITO: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;
set client_min_messages = notice;

-- due faccende quotidiane: una di Elena, una di Franco
set role authenticated;
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
insert into w select 'ce', public.save_chore((select v::uuid from w where k='h'), null, 'Scambio E', 'sparkles',
  (public.household_today((select v::uuid from w where k='h'))::timestamp + time '10:00') at time zone 'Europe/Rome',
  '{"freq":"daily","interval":1}', 'rotation', 'occurrence', 'round_robin', 1, array['e0000000-0000-0000-0000-000000000002']::uuid[]);
insert into w select 'cf', public.save_chore((select v::uuid from w where k='h'), null, 'Scambio F', 'bath',
  (public.household_today((select v::uuid from w where k='h'))::timestamp + time '10:00') at time zone 'Europe/Rome',
  '{"freq":"daily","interval":1}', 'rotation', 'occurrence', 'round_robin', 1, array['f0000000-0000-0000-0000-000000000003']::uuid[]);
insert into w select 'oe', id from public.chore_occurrences where chore_id = (select v::uuid from w where k='ce') order by scheduled_at offset 1 limit 1;
insert into w select 'of', id from public.chore_occurrences where chore_id = (select v::uuid from w where k='cf') order by scheduled_at offset 2 limit 1;
insert into w select 'oe2', id from public.chore_occurrences where chore_id = (select v::uuid from w where k='ce') order by scheduled_at offset 3 limit 1;

-- Franco non può proporre lo scambio di un turno di Elena
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
do $$ begin
  perform public.propose_swap((select v::uuid from w where k='oe'), 'd0000000-0000-0000-0000-000000000001', null);
  raise exception 'TEST FALLITO: scambio del turno di un altro';
exception when insufficient_privilege then raise notice 'ok  solo i propri turni si propongono';
end $$;

-- Elena propone a Franco: lei fa il suo, lui fa quello di lei
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
insert into w select 's1', public.propose_swap((select v::uuid from w where k='oe'), 'f0000000-0000-0000-0000-000000000003', (select v::uuid from w where k='of'));
select pg_temp.check((select status = 'pending' from public.chore_swaps where id = (select v::uuid from w where k='s1')), 'scambio proposto');
do $$ begin
  perform public.propose_swap((select v::uuid from w where k='oe'), 'f0000000-0000-0000-0000-000000000003', null);
  raise exception 'TEST FALLITO: due richieste per lo stesso turno';
exception when unique_violation then raise notice 'ok  una sola richiesta aperta per turno';
end $$;
-- Elena non può rispondere alla propria richiesta
do $$ begin
  perform public.respond_swap((select v::uuid from w where k='s1'), true);
  raise exception 'TEST FALLITO: risponde chi ha proposto';
exception when insufficient_privilege then raise notice 'ok  risponde solo chi riceve';
end $$;
reset role;
select pg_temp.check(exists (select 1 from public.notifications where user_id = 'f0000000-0000-0000-0000-000000000003' and type = 'chore_swap_request'), 'notifica della richiesta a Franco');
set role authenticated;

-- Franco accetta: i turni si scambiano anche se non è amministratore
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
select public.respond_swap((select v::uuid from w where k='s1'), true);
select pg_temp.check((select assignee_id = 'f0000000-0000-0000-0000-000000000003' from public.chore_occurrences where id = (select v::uuid from w where k='oe'))
  and (select assignee_id = 'e0000000-0000-0000-0000-000000000002' from public.chore_occurrences where id = (select v::uuid from w where k='of')),
  'scambio accettato: turni scambiati');
select pg_temp.check((select is_manual_assignment from public.chore_occurrences where id = (select v::uuid from w where k='oe')), 'turni scambiati protetti dal giro');
do $$ begin
  update public.chore_occurrences set assignee_id = 'd0000000-0000-0000-0000-000000000001' where id = (select v::uuid from w where k='oe');
  raise exception 'TEST FALLITO: dopo lo scambio il permesso resta aperto';
exception when insufficient_privilege then raise notice 'ok  il permesso speciale vale solo dentro lo scambio';
end $$;

-- cedere: Elena chiede a Franco di prendersi un suo turno, Franco rifiuta
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
insert into w select 's2', public.propose_swap((select v::uuid from w where k='oe2'), 'f0000000-0000-0000-0000-000000000003', null);
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
select public.respond_swap((select v::uuid from w where k='s2'), false);
select pg_temp.check((select assignee_id = 'e0000000-0000-0000-0000-000000000002' from public.chore_occurrences where id = (select v::uuid from w where k='oe2')), 'rifiuto: il turno resta a chi l''aveva');
-- di nuovo, Elena annulla
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
insert into w select 's3', public.propose_swap((select v::uuid from w where k='oe2'), 'f0000000-0000-0000-0000-000000000003', null);
select public.cancel_swap((select v::uuid from w where k='s3'));
select pg_temp.check((select status = 'cancelled' from public.chore_swaps where id = (select v::uuid from w where k='s3')), 'richiesta annullata');
-- e poi cede davvero
insert into w select 's4', public.propose_swap((select v::uuid from w where k='oe2'), 'f0000000-0000-0000-0000-000000000003', null);
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
select public.respond_swap((select v::uuid from w where k='s4'), true);
select pg_temp.check((select assignee_id = 'f0000000-0000-0000-0000-000000000003' from public.chore_occurrences where id = (select v::uuid from w where k='oe2')), 'cedere: il turno passa a chi accetta');
-- chi non c'entra non vede gli scambi
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.chore_swaps) = 0, 'gli scambi li vedono solo i diretti interessati');

-- ============ Promemoria ============
reset role;
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_key)
values ('e0000000-0000-0000-0000-000000000002', 'https://push.example/elena', 'k', 'a');
-- ora del mattino = adesso
insert into public.push_prefs (user_id, morning_at, evening_at)
values ('e0000000-0000-0000-0000-000000000002', ((now() at time zone 'Europe/Rome')::time - interval '1 minute')::time, '23:59')
on conflict (user_id) do update set morning_at = excluded.morning_at, evening_at = excluded.evening_at, last_morning = null;
insert into w select 'j1', public.push_jobs()::text;
select pg_temp.check(exists (select 1 from jsonb_array_elements((select v::jsonb from w where k='j1')) j where j ->> 'tag' = 'mattina' and j ->> 'endpoint' = 'https://push.example/elena'),
  'promemoria del mattino con i turni di oggi');
select pg_temp.check(exists (select 1 from jsonb_array_elements((select v::jsonb from w where k='j1')) j where j ->> 'tag' like 'chore_swap_response:%'),
  'risposta allo scambio inviata subito a chi aveva chiesto');
insert into w select 'j2', public.push_jobs()::text;
select pg_temp.check(not exists (select 1 from jsonb_array_elements((select v::jsonb from w where k='j2')) j where j ->> 'tag' = 'mattina'), 'il mattino arriva una volta sola');
select pg_temp.check(jsonb_array_length((select v::jsonb from w where k='j2')) = 0, 'le notifiche già mandate non ripartono');
-- spento: niente mattino
update public.push_prefs set morning = false, last_morning = null where user_id = 'e0000000-0000-0000-0000-000000000002';
select pg_temp.check(jsonb_array_length(public.push_jobs()) = 0, 'promemoria spento: niente');
-- la funzione per la chiave di servizio non è chiamabile dall'app
set role authenticated;
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
do $$ begin
  perform public.push_jobs();
  raise exception 'TEST FALLITO: push_jobs chiamabile dall''app';
exception when insufficient_privilege then raise notice 'ok  push_jobs solo per il servizio';
end $$;
reset role;
\echo TEST SCAMBI E PROMEMORIA SUPERATI
