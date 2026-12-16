-- Test funzionali e di sicurezza dello schema (PostgreSQL locale + stub).
-- Ogni controllo fallito interrompe lo script con un errore esplicito.
\set ON_ERROR_STOP 1
\pset tuples_only on
\o /dev/null
set client_min_messages = warning;

-- Utenti: A e B nella "Casa Rossi", C in un altro nucleo.
insert into auth.users (id, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001', 'anna@example.com', '{"first_name":"Anna","last_name":"Rossi"}'),
 ('bbbbbbbb-0000-0000-0000-000000000002', 'bruno@example.com', '{"first_name":"Bruno","last_name":"Rossi"}'),
 ('cccccccc-0000-0000-0000-000000000003', 'carla@example.com', '{"first_name":"Carla","last_name":"Bianchi"}');

create temp table ctx (k text primary key, v text);
grant all on ctx to authenticated;

create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'TEST FALLITO: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;
set client_min_messages = notice;

-- ============ Anna crea il nucleo e invita Bruno =====================
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into ctx values ('h1', public.create_household('Casa Rossi'));
insert into ctx select 'token', token from public.create_invite((select v::uuid from ctx where k='h1'), 'bruno@example.com');
select pg_temp.check((select count(*) from public.categories where household_id = (select v::uuid from ctx where k='h1')) > 40, 'categorie predefinite create');

-- ============ Carla crea il proprio nucleo ============================
set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
insert into ctx values ('h2', public.create_household('Casa Bianchi'));
-- Carla non può usare l'invito nominativo di Bruno
do $$ begin
  perform public.accept_invite((select v from ctx where k='token'));
  raise exception 'TEST FALLITO: invito accettato da email sbagliata';
exception when insufficient_privilege then raise notice 'ok  invito nominativo rifiutato per email diversa';
end $$;

-- ============ Bruno accetta =========================================
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
select pg_temp.check(public.accept_invite((select v from ctx where k='token')) = (select v::uuid from ctx where k='h1'), 'Bruno accetta l''invito');
do $$ begin
  perform public.accept_invite((select v from ctx where k='token'));
  raise exception 'TEST FALLITO: invito riusato';
exception when raise_exception then
  if sqlerrm like 'TEST FALLITO%' then raise; end if;
  raise notice 'ok  invito non riutilizzabile';
end $$;
select pg_temp.check((select count(*) from public.household_members where household_id = (select v::uuid from ctx where k='h1')) = 2, 'due membri nella Casa Rossi');
do $$ begin
  perform public.create_invite((select v::uuid from ctx where k='h1'));
  raise exception 'TEST FALLITO: un membro ha creato un invito';
exception when insufficient_privilege then raise notice 'ok  solo gli admin invitano';
end $$;
do $$ begin
  perform token_hash from public.household_invites;
  raise exception 'TEST FALLITO: hash del token leggibile';
exception when insufficient_privilege then raise notice 'ok  hash del token non leggibile';
end $$;
-- Bruno non può promuoversi admin
do $$ begin
  update public.household_members set role = 'admin' where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
  raise exception 'TEST FALLITO: un membro si è promosso admin';
exception when insufficient_privilege then raise notice 'ok  un membro non può promuoversi';
end $$;
update public.household_members set color = '#22AA66' where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
select pg_temp.check((select color from public.household_members where user_id = 'bbbbbbbb-0000-0000-0000-000000000002') = '#22AA66', 'un membro può cambiare il proprio colore');

-- ============ Ricorrenze ============================================
select pg_temp.check(
  (select array_agg(d order by d) from public.recurrence_dates('{"freq":"weekly","interval":2,"by_weekday":[1,4]}', '2026-12-07', '2026-12-01', '2027-01-10') d)
  = array['2026-12-07','2026-12-10','2026-12-21','2026-12-24','2027-01-04','2027-01-07']::date[],
  'settimanale ogni 2 settimane lun/gio');
select pg_temp.check(
  (select array_agg(d order by d) from public.recurrence_dates('{"freq":"monthly","by_monthday":31}', '2027-01-31', '2027-01-01', '2027-04-30') d)
  = array['2027-01-31','2027-02-28','2027-03-31','2027-04-30']::date[],
  'mensile il 31 → ultimo giorno nei mesi corti');
select pg_temp.check(
  (select count(*) from public.recurrence_dates('{"freq":"daily","interval":3,"count":4}', '2027-01-01', '2027-01-01', '2027-12-31')) = 4,
  'ogni 3 giorni con limite di 4 ripetizioni');
select pg_temp.check(public.recurrence_next_date('{"freq":"monthly","interval":6}', '2026-06-15', '2026-06-15') = '2026-12-15', 'prossima data ogni 6 mesi');
select pg_temp.check(not public.is_valid_recurrence('{"freq":"hourly"}'), 'ricorrenza non valida rifiutata');

-- ============ Turni con rotazione ===================================
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into public.chores (id, household_id, name, starts_at, recurrence, rotation_mode, created_by)
values ('dddddddd-0000-0000-0000-000000000001', (select v::uuid from ctx where k='h1'), 'Lavare i piatti',
        date_trunc('day', now()) + interval '20 hours', null, 'round_robin', auth.uid());
insert into public.chore_rotation_members (household_id, chore_id, user_id, position) values
 ((select v::uuid from ctx where k='h1'), 'dddddddd-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 1),
 ((select v::uuid from ctx where k='h1'), 'dddddddd-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 2);
-- ora il turno diventa giornaliero: il trigger rigenera con la rotazione
update public.chores set recurrence = '{"freq":"daily"}' where id = 'dddddddd-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.chore_occurrences where chore_id = 'dddddddd-0000-0000-0000-000000000001') between 60 and 62, 'occorrenze generate per ~60 giorni');
select pg_temp.check((
  select bool_and(a <> b) from (
    select assignee_id a, lead(assignee_id) over (order by scheduled_at) b
    from public.chore_occurrences where chore_id = 'dddddddd-0000-0000-0000-000000000001') x where b is not null),
  'rotazione a giro: assegnatari alternati');
select pg_temp.check((select count(distinct assignee_id) from public.chore_occurrences where chore_id = 'dddddddd-0000-0000-0000-000000000001') = 2, 'entrambi i membri nella rotazione');

-- Bilanciata: un secondo turno quotidiano deve compensare il carico
insert into public.chores (id, household_id, name, starts_at, recurrence, rotation_mode, created_by)
values ('dddddddd-0000-0000-0000-000000000002', (select v::uuid from ctx where k='h1'), 'Portare fuori la spazzatura',
        date_trunc('day', now()) + interval '21 hours', null, 'balanced', auth.uid());
insert into public.chore_rotation_members (household_id, chore_id, user_id, position) values
 ((select v::uuid from ctx where k='h1'), 'dddddddd-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 1),
 ((select v::uuid from ctx where k='h1'), 'dddddddd-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 2);
update public.chores set recurrence = '{"freq":"daily"}' where id = 'dddddddd-0000-0000-0000-000000000002';
select pg_temp.check((
  select max(n) - min(n) <= 2 from (select assignee_id, count(*) n from public.chore_occurrences
    where household_id = (select v::uuid from ctx where k='h1') group by assignee_id) x),
  'rotazione bilanciata: carico totale equilibrato');
select pg_temp.check((
  select count(*) filter (where n = 2) from (
    select (scheduled_at at time zone 'Europe/Rome')::date, assignee_id, count(*) n
    from public.chore_occurrences where household_id = (select v::uuid from ctx where k='h1') group by 1, 2) x) <= 3,
  'rotazione bilanciata: raramente due turni alla stessa persona lo stesso giorno');
select pg_temp.check((select count(*) from public.chore_occurrences where assignee_id is null) = 0, 'nessuna occorrenza senza assegnatario');

-- Bruno completa il proprio primo turno
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
insert into ctx select 'occB', id from public.chore_occurrences
  where assignee_id = 'bbbbbbbb-0000-0000-0000-000000000002' order by scheduled_at limit 1;
update public.chore_occurrences set status = 'done', completion_notes = 'fatto!' where id = (select v::uuid from ctx where k='occB');
select pg_temp.check((select completed_by = 'bbbbbbbb-0000-0000-0000-000000000002' and completed_at is not null and points_awarded = 0
  from public.chore_occurrences where id = (select v::uuid from ctx where k='occB')), 'completamento registra chi e quando (punti disattivati)');
select pg_temp.check(exists (select 1 from public.activity_log where action = 'completed' and actor_id = 'bbbbbbbb-0000-0000-0000-000000000002'), 'storico attività aggiornato');
-- riassegnazione manuale (da amministratore: Anna)
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.chore_occurrences set assignee_id = 'aaaaaaaa-0000-0000-0000-000000000001'
  where id = (select id from public.chore_occurrences where assignee_id = 'bbbbbbbb-0000-0000-0000-000000000002' and status = 'todo' order by scheduled_at limit 1);
select pg_temp.check(exists (select 1 from public.chore_occurrences where status = 'todo' and reassigned_from = 'bbbbbbbb-0000-0000-0000-000000000002' and is_manual_assignment), 'riassegnazione manuale tracciata');
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
select pg_temp.check(exists (select 1 from public.notifications where type = 'chore_assigned'), 'Bruno notificato dei turni assegnati');
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.check(not exists (select 1 from public.notifications where user_id <> auth.uid()), 'ognuno vede solo le proprie notifiche');

-- ============ Bollette =============================================
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into public.bills (id, household_id, provider, amount, due_date, category_id, created_by)
values ('eeeeeeee-0000-0000-0000-000000000001', (select v::uuid from ctx where k='h1'), 'Enel Energia', 84.30,
        public.household_today((select v::uuid from ctx where k='h1')) + 3,
        (select id from public.categories where household_id = (select v::uuid from ctx where k='h1') and name = 'Energia elettrica'), auth.uid());
insert into public.bills (id, household_id, provider, amount, due_date, created_by)
values ('eeeeeeee-0000-0000-0000-000000000002', (select v::uuid from ctx where k='h1'), 'Acquedotto', 40, public.household_today((select v::uuid from ctx where k='h1')) - 2, auth.uid());
select pg_temp.check((select status from public.bills_with_status where id = 'eeeeeeee-0000-0000-0000-000000000001') = 'due_soon', 'bolletta tra 3 giorni = in scadenza');
select pg_temp.check((select status from public.bills_with_status where id = 'eeeeeeee-0000-0000-0000-000000000002') = 'overdue', 'bolletta passata = scaduta');
insert into public.bill_payments (household_id, bill_id, amount) values ((select v::uuid from ctx where k='h1'), 'eeeeeeee-0000-0000-0000-000000000001', 50);
select pg_temp.check((select status from public.bills_with_status where id = 'eeeeeeee-0000-0000-0000-000000000001') = 'due_soon', 'pagamento parziale: non ancora pagata');
insert into public.bill_payments (household_id, bill_id, amount) values ((select v::uuid from ctx where k='h1'), 'eeeeeeee-0000-0000-0000-000000000001', 34.30);
select pg_temp.check((select status from public.bills_with_status where id = 'eeeeeeee-0000-0000-0000-000000000001') = 'paid', 'pagamento confermato: pagata');

insert into public.bill_series (household_id, provider, expected_amount, first_due_date, recurrence, created_by)
values ((select v::uuid from ctx where k='h1'), 'Fastweb', 29.95, public.household_today((select v::uuid from ctx where k='h1')) + 5, '{"freq":"monthly"}', auth.uid());
select pg_temp.check((select count(*) from public.bills where provider = 'Fastweb' and is_estimate) between 2 and 3, 'serie mensile genera le bollette stimate');

set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
select pg_temp.check(exists (select 1 from public.notifications where type = 'bill_created'), 'Bruno notificato della nuova bolletta');
delete from public.bills where id = 'eeeeeeee-0000-0000-0000-000000000002';
select pg_temp.check(exists (select 1 from public.bills where id = 'eeeeeeee-0000-0000-0000-000000000002'), 'un membro non cancella dati altrui');

-- ============ Appuntamenti e documenti con scadenza =================
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into public.appointments (household_id, title, starts_at, status, contact_company, created_by)
values ((select v::uuid from ctx where k='h1'), 'Tecnico del depuratore', now() + interval '2 days', 'to_confirm', 'Culligan', auth.uid());
insert into public.documents (id, household_id, title, storage_path, mime_type, size_bytes, expires_on, uploaded_by)
values ('ffffffff-0000-0000-0000-000000000001', (select v::uuid from ctx where k='h1'), 'Carta d''identità Anna',
        (select v from ctx where k='h1') || '/doc1/ci.pdf', 'application/pdf', 120000,
        public.household_today((select v::uuid from ctx where k='h1')) + 20, auth.uid());
select pg_temp.check(exists (select 1 from public.activity_log where entity_type = 'document'), 'caricamento documento nello storico');
do $$ begin
  insert into public.documents (household_id, title, storage_path, mime_type, size_bytes)
  values ((select v::uuid from ctx where k='h1'), 'Fuori posto', 'altro/x.pdf', 'application/pdf', 10);
  raise exception 'TEST FALLITO: percorso file fuori dal nucleo accettato';
exception when check_violation then raise notice 'ok  il file deve stare nella cartella del nucleo';
end $$;

-- ============ Attività ricorrente ===================================
insert into public.tasks (id, household_id, title, due_at, recurrence, created_by)
values ('99999999-0000-0000-0000-000000000001', (select v::uuid from ctx where k='h1'), 'Rinnovare abbonamento bus', now() + interval '1 day', '{"freq":"monthly"}', auth.uid());
update public.tasks set status = 'done' where id = '99999999-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.tasks where previous_task_id = '99999999-0000-0000-0000-000000000001' and status = 'todo') = 1, 'attività ricorrente crea la successiva');

-- ============ Spesa =================================================
insert into public.shopping_lists (id, household_id, name, created_by)
values ('77777777-0000-0000-0000-000000000001', (select v::uuid from ctx where k='h1'), 'Supermercato', auth.uid());
insert into public.shopping_items (household_id, list_id, name, quantity, unit)
values ((select v::uuid from ctx where k='h1'), '77777777-0000-0000-0000-000000000001', 'Latte', 2, 'l');
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
update public.shopping_items set is_checked = true where name = 'Latte';
select pg_temp.check((select checked_by = 'bbbbbbbb-0000-0000-0000-000000000002' from public.shopping_items where name = 'Latte'), 'si vede chi ha preso il prodotto');
select pg_temp.check((select purchase_count = 1 from public.shopping_products where name = 'Latte'), 'catalogo aggiornato (prodotti frequenti)');
select pg_temp.check((select count(*) from public.shopping_purchases) = 1, 'storico acquisti registrato');

-- ============ Raccolta differenziata e agenda =======================
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into public.waste_types (id, household_id, name) values ('66666666-0000-0000-0000-000000000001', (select v::uuid from ctx where k='h1'), 'Carta');
insert into public.waste_schedules (id, household_id, waste_type_id, starts_on, recurrence, expose_from, created_by)
values ('66666666-0000-0000-0000-000000000002', (select v::uuid from ctx where k='h1'), '66666666-0000-0000-0000-000000000001',
        '2026-12-07', '{"freq":"weekly","by_weekday":[1]}', '20:00', auth.uid());
insert into public.waste_exceptions (household_id, schedule_id, original_date, new_date)
values ((select v::uuid from ctx where k='h1'), '66666666-0000-0000-0000-000000000002', '2026-12-28', '2026-12-29');
select pg_temp.check((select array_agg((starts_at at time zone 'Europe/Rome')::date order by starts_at)
  from public.get_agenda((select v::uuid from ctx where k='h1'), '2026-12-20', '2027-01-06') where kind = 'waste')
  = array['2026-12-21','2026-12-29','2027-01-04']::date[], 'raccolta del lunedì con eccezione spostata a martedì');
select pg_temp.check((select count(distinct kind) from public.get_agenda((select v::uuid from ctx where k='h1'), public.household_today((select v::uuid from ctx where k='h1')) - 3, public.household_today((select v::uuid from ctx where k='h1')) + 30)) >= 5, 'agenda unificata con almeno 5 tipi di impegno (turni, appuntamenti, attività, bollette, documenti)');
select pg_temp.check((public.get_dashboard_summary((select v::uuid from ctx where k='h1')) ->> 'bills_overdue')::int = 1, 'riepilogo dashboard');
select pg_temp.check((select count(*) from public.global_search((select v::uuid from ctx where k='h1'), 'identita')) >= 1, 'ricerca globale trova il documento (accenti ignorati)');
select pg_temp.check((select count(*) from public.global_search((select v::uuid from ctx where k='h1'), 'ENEL')) = 1, 'ricerca senza distinzione maiuscole');
select pg_temp.check((select count(*) from public.get_member_chore_stats((select v::uuid from ctx where k='h1'), '2026-01-01', '2027-12-31')) = 2, 'statistiche per membro');
select pg_temp.check((select sum(paid) from public.get_expense_stats((select v::uuid from ctx where k='h1'), '2026-01-01', '2027-12-31')) = 84.30, 'statistiche spese: pagato');

-- ============ Isolamento tra nuclei (Carla) =========================
set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
select pg_temp.check((select count(*) from public.bills) = 0, 'Carla non vede bollette altrui');
select pg_temp.check((select count(*) from public.chore_occurrences) = 0, 'Carla non vede turni altrui');
select pg_temp.check((select count(*) from public.households) = 1, 'Carla vede solo il proprio nucleo');
select pg_temp.check((select count(*) from public.profiles) = 1, 'Carla vede solo il proprio profilo');
select pg_temp.check((select count(*) from public.activity_log where household_id = (select v::uuid from ctx where k='h1')) = 0, 'Carla non vede lo storico altrui');
do $$ begin
  insert into public.bills (household_id, provider, amount, due_date) values ((select v::uuid from ctx where k='h1'), 'Intruso', 1, current_date);
  raise exception 'TEST FALLITO: inserimento in nucleo altrui';
exception when insufficient_privilege then raise notice 'ok  Carla non scrive nel nucleo altrui';
end $$;
update public.bills set amount = 0 where provider = 'Enel Energia';
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.check((select amount from public.bills where provider = 'Enel Energia') = 84.30, 'Carla non modifica bollette altrui');
set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
do $$ begin
  perform public.get_agenda((select v::uuid from ctx where k='h1'), current_date, current_date + 7);
  raise exception 'TEST FALLITO: agenda altrui leggibile';
exception when insufficient_privilege then raise notice 'ok  Carla non legge l''agenda altrui';
end $$;
-- chiave esterna composita: categoria di un altro nucleo
do $$ begin
  insert into public.tasks (household_id, title, category_id, created_by)
  values ((select v::uuid from ctx where k='h2'), 'Prova',
          (select id from public.categories where household_id = (select v::uuid from ctx where k='h2') limit 1), auth.uid());
  insert into public.tasks (household_id, title, category_id, created_by)
  values ((select v::uuid from ctx where k='h2'), 'Prova', 'dddddddd-0000-0000-0000-00000000ffff', auth.uid());
  raise exception 'TEST FALLITO: categoria estranea accettata';
exception when foreign_key_violation then raise notice 'ok  impossibile collegare dati di un altro nucleo';
end $$;
-- non si può spostare una riga in un altro nucleo
insert into public.tasks (id, household_id, title, created_by) values ('99999999-0000-0000-0000-000000000009', (select v::uuid from ctx where k='h2'), 'Mio', auth.uid());
do $$ begin
  update public.tasks set household_id = (select v::uuid from ctx where k='h1') where id = '99999999-0000-0000-0000-000000000009';
  raise exception 'TEST FALLITO: riga spostata di nucleo';
exception when insufficient_privilege then raise notice 'ok  household_id non modificabile';
end $$;
-- storage
do $$ begin
  insert into storage.objects (bucket_id, name, owner) values ('household-files', (select v from ctx where k='h1') || '/x/bolletta.pdf', auth.uid());
  raise exception 'TEST FALLITO: upload in cartella altrui';
exception when insufficient_privilege then raise notice 'ok  Carla non carica file nel nucleo altrui';
end $$;
insert into storage.objects (bucket_id, name, owner) values ('household-files', (select v from ctx where k='h2') || '/x/mio.pdf', auth.uid());
select pg_temp.check((select count(*) from storage.objects) = 1, 'storage: Carla vede solo i propri file');

-- ============ Ultimo amministratore ================================
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$ begin
  delete from public.household_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000001' and household_id = (select v::uuid from ctx where k='h1');
  raise exception 'TEST FALLITO: rimosso l''ultimo admin';
exception when raise_exception then
  if sqlerrm like 'TEST FALLITO%' then raise; end if;
  raise notice 'ok  il nucleo conserva almeno un amministratore';
end $$;
-- l'admin può cancellare dati creati da altri e rimuovere membri
delete from public.household_members where user_id = 'bbbbbbbb-0000-0000-0000-000000000002';
select pg_temp.check((select count(*) from public.household_members where household_id = (select v::uuid from ctx where k='h1')) = 1, 'admin rimuove un membro');
select pg_temp.check((select count(*) from public.chore_occurrences where assignee_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 0, 'turni del membro rimosso restano senza assegnatario');

-- ============ Anonimo =============================================
reset role;
set role anon;
do $$ begin
  perform 1 from public.households;
  raise exception 'TEST FALLITO: anonimo legge i nuclei';
exception when insufficient_privilege then raise notice 'ok  utente anonimo senza accesso';
end $$;
reset role;

-- ============ Job pianificati (eseguiti come service) ===============
insert into public.bills (household_id, provider, amount, due_date)
values ((select v::uuid from ctx where k='h1'), 'Italgas', 61, public.household_today((select v::uuid from ctx where k='h1')) + 5);
select public.job_generate_occurrences();
select public.job_generate_reminders();
select pg_temp.check(exists (select 1 from public.notifications where type = 'bill_due'), 'job promemoria: bollette in scadenza');
select pg_temp.check((select count(*) from public.notifications where dedupe_key like 'bill_due:%') = 1, 'promemoria non duplicati');
select pg_temp.check(exists (select 1 from public.notifications where type = 'document_expiring'), 'job promemoria: documento in scadenza');
select public.job_generate_reminders();
select pg_temp.check((select count(*) from public.notifications where dedupe_key like 'bill_due:%') = 1, 'job ripetuto: nessun duplicato');
\echo TUTTI I TEST SUPERATI
