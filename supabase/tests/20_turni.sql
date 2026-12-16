-- Test dei turni (0.1.2): giro, lista libera, permessi, spostamenti, Non fatto, statistiche.
-- Da eseguire dopo apply.sh (e anche dopo 10_behaviour_and_security.sql).
\set ON_ERROR_STOP 1
\pset tuples_only on
\o /dev/null
set client_min_messages = warning;
reset role;

insert into auth.users (id, email) values
 ('d0000000-0000-0000-0000-000000000001', 'dario@example.com'),
 ('e0000000-0000-0000-0000-000000000002', 'elena@example.com'),
 ('f0000000-0000-0000-0000-000000000003', 'franco@example.com');

create temp table t (k text primary key, v text);
grant all on t to authenticated;
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'TEST FALLITO: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;
set client_min_messages = notice;

-- Dario crea la casa (amministratore), Elena e Franco entrano come membri
set role authenticated;
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
insert into t values ('h', public.create_household('Casa Turni'));
insert into t select 'inv1', token from public.create_invite((select v::uuid from t where k='h'));
insert into t select 'inv2', token from public.create_invite((select v::uuid from t where k='h'));
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
select public.accept_invite((select v from t where k='inv1'));
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
select public.accept_invite((select v from t where k='inv2'));

-- ============ Giro a ogni volta, a turno ============================
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
insert into t select 'c_rr', public.save_chore((select v::uuid from t where k='h'), null, 'Lavastoviglie', '🍽️',
  (public.household_today((select v::uuid from t where k='h'))::timestamp + time '09:00') at time zone 'Europe/Rome',
  '{"freq":"daily","interval":1}', 'rotation', 'occurrence', 'round_robin', 1,
  array['d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','f0000000-0000-0000-0000-000000000003']::uuid[]);
select pg_temp.check((select count(*) from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_rr')) between 55 and 62, 'giro: occorrenze generate');
select pg_temp.check((
  select bool_and(a is distinct from b) from (
    select assignee_id a, lag(assignee_id) over (order by scheduled_at) b
    from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_rr')) x where b is not null),
  'giro a turno: mai due volte di fila la stessa persona');
select pg_temp.check((select array_agg(assignee_id order by scheduled_at) from (select assignee_id, scheduled_at from public.chore_occurrences
  where chore_id = (select v::uuid from t where k='c_rr') order by scheduled_at limit 3) x)
  = array['d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','f0000000-0000-0000-0000-000000000003']::uuid[],
  'giro a turno: nell''ordine scelto');

-- ============ Giro a settimana =====================================
insert into t select 'c_wk', public.save_chore((select v::uuid from t where k='h'), null, 'Bagno', '🛁',
  (public.household_today((select v::uuid from t where k='h'))::timestamp + time '09:00') at time zone 'Europe/Rome',
  '{"freq":"daily","interval":1}', 'rotation', 'week', 'round_robin', 3,
  array['d0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002']::uuid[]);
select pg_temp.check((
  select bool_and(n = 1) from (
    select date_trunc('week', scheduled_at at time zone 'Europe/Rome') w, count(distinct assignee_id) n
    from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_wk') group by 1) x),
  'giro a settimana: una sola persona per settimana');
select pg_temp.check((
  select bool_and(a is distinct from b) from (
    select a, lag(a) over (order by w) b from (
      select date_trunc('week', scheduled_at at time zone 'Europe/Rome') w, min(assignee_id::text) a
      from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_wk') group by 1) y) x where b is not null),
  'giro a settimana: settimane consecutive a persone diverse');

-- giro a settimana equilibrato: comunque una persona per settimana
insert into t select 'c_wb', public.save_chore((select v::uuid from t where k='h'), null, 'Piante', '🪴',
  (public.household_today((select v::uuid from t where k='h'))::timestamp + time '09:00') at time zone 'Europe/Rome',
  '{"freq":"weekly","interval":1,"by_weekday":[2,6]}', 'rotation', 'week', 'balanced', 1,
  array['e0000000-0000-0000-0000-000000000002','f0000000-0000-0000-0000-000000000003']::uuid[]);
select pg_temp.check((
  select bool_and(n = 1) from (
    select date_trunc('week', scheduled_at at time zone 'Europe/Rome') w, count(distinct assignee_id) n
    from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_wb') group by 1) x),
  'giro a settimana equilibrato: una persona per settimana');

-- ============ Lista libera ==========================================
insert into t select 'c_free', public.save_chore((select v::uuid from t where k='h'), null, 'Lavatrice', '🧺',
  (public.household_today((select v::uuid from t where k='h'))::timestamp + time '09:00') at time zone 'Europe/Rome',
  '{"freq":"daily","interval":3}', 'free', 'occurrence', 'round_robin', 2, null);
select pg_temp.check((select count(*) > 15 and bool_and(assignee_id is null) from public.chore_occurrences
  where chore_id = (select v::uuid from t where k='c_free')), 'lista libera: turni senza nessuno');

insert into t select 'o1', id from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_free') order by scheduled_at limit 1;
insert into t select 'o2', id from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_free') order by scheduled_at offset 1 limit 1;

-- Elena si prende un turno
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
update public.chore_occurrences set assignee_id = auth.uid() where id = (select v::uuid from t where k='o1');
select pg_temp.check((select assignee_id = 'e0000000-0000-0000-0000-000000000002' and is_manual_assignment and status = 'todo'
  from public.chore_occurrences where id = (select v::uuid from t where k='o1')), 'membro: si prende un turno libero');

-- Elena non può darlo a Franco
do $$ begin
  update public.chore_occurrences set assignee_id = 'f0000000-0000-0000-0000-000000000003' where id = (select v::uuid from t where k='o2');
  raise exception 'TEST FALLITO: un membro ha dato un turno a un altro';
exception when insufficient_privilege then raise notice 'ok  membro: non può dare un turno a un altro';
end $$;

-- Elena lascia il suo
update public.chore_occurrences set assignee_id = null where id = (select v::uuid from t where k='o1');
select pg_temp.check((select assignee_id is null from public.chore_occurrences where id = (select v::uuid from t where k='o1')), 'membro: lascia un turno suo');

-- Dario (amministratore) lo dà a Franco
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
update public.chore_occurrences set assignee_id = 'f0000000-0000-0000-0000-000000000003' where id = (select v::uuid from t where k='o2');
select pg_temp.check((select assignee_id = 'f0000000-0000-0000-0000-000000000003' from public.chore_occurrences where id = (select v::uuid from t where k='o2')), 'amministratore: dà un turno a un altro');

-- rigenerare non tocca i turni assegnati a mano
select public.regenerate_chore((select v::uuid from t where k='c_free'));
select pg_temp.check((select assignee_id = 'f0000000-0000-0000-0000-000000000003' from public.chore_occurrences where id = (select v::uuid from t where k='o2')), 'rigenerazione: assegnazione a mano protetta');

-- ============ Spostare un turno =====================================
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
insert into t select 'cnt', count(*) from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_rr');
insert into t select 'o3', id from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_rr') order by scheduled_at offset 1 limit 1;
select public.move_chore_occurrence((select v::uuid from t where k='o3'), public.household_today((select v::uuid from t where k='h')) + 2);
select pg_temp.check((select original_at is not null and (scheduled_at at time zone 'Europe/Rome')::date = public.household_today(household_id) + 2
  from public.chore_occurrences where id = (select v::uuid from t where k='o3')), 'chiunque sposta un turno; resta la data di origine');
select pg_temp.check((select count(distinct scheduled_at) = count(*) from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_rr')), 'spostato su un giorno occupato: resta distinto');
select public.regenerate_chore((select v::uuid from t where k='c_rr'));
select pg_temp.check((select count(*) from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_rr')) = (select v::bigint from t where k='cnt'),
  'rigenerazione: il turno spostato non si ricrea nel giorno di prima');
do $$ begin
  perform public.move_chore_occurrence((select v::uuid from t where k='o3'), public.household_today((select v::uuid from t where k='h')) - 3);
  raise exception 'TEST FALLITO: spostato nel passato';
exception when invalid_parameter_value then raise notice 'ok  non si sposta nel passato';
end $$;

-- ============ Non fatto automatico ==================================
reset role;
-- un turno di ieri ancora da fare (come se fosse stato generato ieri)
insert into public.chore_occurrences (household_id, chore_id, scheduled_at, assignee_id)
select (select v::uuid from t where k='h'), (select v::uuid from t where k='c_wk'),
  ((public.household_today((select v::uuid from t where k='h')) - 1)::timestamp + time '09:00') at time zone 'Europe/Rome',
  'e0000000-0000-0000-0000-000000000002'
on conflict do nothing;
select public.job_mark_missed_chores();
insert into t select 'o4', id from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_wk')
  and (scheduled_at at time zone 'Europe/Rome')::date = public.household_today(household_id) - 1;
select pg_temp.check((select status = 'skipped' and missed_at is not null from public.chore_occurrences where id = (select v::uuid from t where k='o4')), 'fine giornata: diventa Non fatto');
select pg_temp.check(not exists (select 1 from public.chore_occurrences where household_id = (select v::uuid from t where k='h')
  and status = 'skipped' and (scheduled_at at time zone 'Europe/Rome')::date >= public.household_today(household_id)), 'oggi e dopo non diventano Non fatto');

-- Franco lo rimette a oggi: torna da fare ma resta contato
set role authenticated;
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
select public.move_chore_occurrence((select v::uuid from t where k='o4'), public.household_today((select v::uuid from t where k='h')));
select pg_temp.check((select status = 'todo' and missed_at is not null and original_at is not null from public.chore_occurrences where id = (select v::uuid from t where k='o4')),
  'Non fatto spostato: torna da fare e resta contato');

-- ============ Statistiche ===========================================
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
update public.chore_occurrences set status = 'done' where id = (select v::uuid from t where k='o4');
select pg_temp.check((
  select (p ->> 'done')::int = 1 and (p ->> 'missed')::int = 1
  from jsonb_array_elements(public.get_chore_stats((select v::uuid from t where k='h'), public.household_today((select v::uuid from t where k='h')) - 7, public.household_today((select v::uuid from t where k='h')))
    -> 'people') p
  where p ->> 'user_id' = 'e0000000-0000-0000-0000-000000000002'), 'statistiche: fatti e non fatti per persona');
select pg_temp.check((
  select jsonb_array_length(public.get_chore_stats((select v::uuid from t where k='h'), public.household_today((select v::uuid from t where k='h')) - 7, public.household_today((select v::uuid from t where k='h'))) -> 'neglected') = 1),
  'statistiche: faccende trascurate');

-- ============ Modifica ed eliminazione ==============================
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
select public.save_chore((select v::uuid from t where k='h'), (select v::uuid from t where k='c_free'), 'Lavatrice e stendere', '🧺',
  (public.household_today((select v::uuid from t where k='h'))::timestamp + time '09:00') at time zone 'Europe/Rome',
  '{"freq":"weekly","interval":1,"by_weekday":[1,4]}', 'rotation', 'occurrence', 'balanced', 2,
  array['e0000000-0000-0000-0000-000000000002','f0000000-0000-0000-0000-000000000003']::uuid[]);
select pg_temp.check((select count(*) filter (where assignee_id is null and not is_manual_assignment) = 0
  from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_free')
    and scheduled_at >= now()), 'modifica: da lista libera a giro, turni futuri assegnati');

set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
do $$ begin
  perform public.archive_chore((select v::uuid from t where k='c_rr'));
  raise exception 'TEST FALLITO: un membro ha eliminato la faccenda di un altro';
exception when insufficient_privilege then raise notice 'ok  membro: non elimina la faccenda di un altro';
end $$;
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
select public.archive_chore((select v::uuid from t where k='c_rr'));
select pg_temp.check((select not is_active from public.chores where id = (select v::uuid from t where k='c_rr'))
  and not exists (select 1 from public.chore_occurrences where chore_id = (select v::uuid from t where k='c_rr') and status = 'todo' and scheduled_at > now() + interval '1 day'),
  'eliminazione: la faccenda si spegne e i turni futuri spariscono');

-- ============ Casa di altri =========================================
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$ begin
  perform public.get_chore_stats((select v::uuid from t where k='h'), current_date - 7, current_date);
  raise exception 'TEST FALLITO: statistiche di un''altra casa';
exception when insufficient_privilege then raise notice 'ok  statistiche solo della propria casa';
end $$;
do $$ begin
  perform public.move_chore_occurrence((select v::uuid from t where k='o2'), current_date + 1);
  raise exception 'TEST FALLITO: spostato un turno di un''altra casa';
exception when insufficient_privilege then raise notice 'ok  non si spostano turni di altre case';
end $$;
reset role;
\echo TEST TURNI SUPERATI
