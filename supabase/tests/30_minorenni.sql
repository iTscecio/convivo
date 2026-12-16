-- Test dei minorenni (0.1.3). Da eseguire dopo 10_ e 20_ (usa la casa di 20_turni).
\set ON_ERROR_STOP 1
\pset tuples_only on
\o /dev/null
set client_min_messages = warning;
reset role;
create temp table m (k text primary key, v text);
grant all on m to authenticated;
insert into m select 'h', id from public.households where name = 'Casa Turni';
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'TEST FALLITO: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;
set client_min_messages = notice;

-- dati: una bolletta, un documento, un'attività in scadenza
insert into public.bills (household_id, provider, amount, due_date)
values ((select v::uuid from m where k='h'), 'Enel', 80, public.household_today((select v::uuid from m where k='h')) + 3);
insert into public.documents (household_id, title, storage_path, mime_type, size_bytes, expires_on)
values ((select v::uuid from m where k='h'), 'Assicurazione', (select v from m where k='h') || '/x/polizza.pdf', 'application/pdf', 1000,
        public.household_today((select v::uuid from m where k='h')) + 3);

set role authenticated;
-- Elena (membro) non può segnarsi minorenne né segnare altri
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
do $$ begin
  update public.household_members set is_minor = true where user_id = 'f0000000-0000-0000-0000-000000000003' and household_id = (select v::uuid from m where k='h');
  if exists (select 1 from public.household_members where user_id = 'f0000000-0000-0000-0000-000000000003' and is_minor) then
    raise exception 'TEST FALLITO: un membro ha segnato un minorenne';
  end if;
  raise notice 'ok  membro: non cambia il flag degli altri (nessuna riga aggiornata)';
end $$;
do $$ begin
  update public.household_members set is_minor = true where user_id = auth.uid() and household_id = (select v::uuid from m where k='h');
  raise exception 'TEST FALLITO: un membro si è segnato minorenne da solo';
exception when insufficient_privilege then raise notice 'ok  membro: non cambia il proprio flag';
end $$;

-- Dario (amministratore) segna Franco minorenne
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
update public.household_members set is_minor = true where user_id = 'f0000000-0000-0000-0000-000000000003' and household_id = (select v::uuid from m where k='h');
select pg_temp.check((select is_minor from public.household_members where user_id = 'f0000000-0000-0000-0000-000000000003' and household_id = (select v::uuid from m where k='h')), 'amministratore: segna un minorenne');
do $$ begin
  update public.household_members set role = 'admin' where user_id = 'f0000000-0000-0000-0000-000000000003' and household_id = (select v::uuid from m where k='h');
  raise exception 'TEST FALLITO: minorenne amministratore';
exception when check_violation then raise notice 'ok  un minorenne non può essere amministratore';
end $$;
select pg_temp.check((select count(*) from public.bills where household_id = (select v::uuid from m where k='h')) = 1, 'adulto: vede le bollette');
select pg_temp.check((select (public.get_dashboard_summary((select v::uuid from m where k='h')) ->> 'bills_unpaid_amount')::numeric) = 80, 'adulto: importo da pagare in home');

-- Franco (minorenne)
set request.jwt.claim.sub = 'f0000000-0000-0000-0000-000000000003';
select pg_temp.check((select count(*) from public.bills) = 0, 'minorenne: niente bollette');
select pg_temp.check((select count(*) from public.bills_with_status) = 0, 'minorenne: niente bollette (vista)');
select pg_temp.check((select count(*) from public.documents) = 0, 'minorenne: niente documenti');
select pg_temp.check((select count(*) from public.chore_occurrences) > 0, 'minorenne: vede i turni');
select pg_temp.check((select (public.get_dashboard_summary((select v::uuid from m where k='h')) ->> 'bills_unpaid_amount')::numeric) = 0, 'minorenne: niente importi in home');
select pg_temp.check(not exists (select 1 from public.get_agenda((select v::uuid from m where k='h'), current_date - 1, current_date + 10) where kind in ('bill', 'document')), 'minorenne: agenda senza bollette e documenti');
select pg_temp.check(exists (select 1 from public.get_agenda((select v::uuid from m where k='h'), current_date - 1, current_date + 10) where kind = 'chore'), 'minorenne: agenda con i turni');
select pg_temp.check(not exists (select 1 from public.global_search((select v::uuid from m where k='h'), 'enel')), 'minorenne: ricerca senza bollette');
do $$ begin
  perform public.get_expense_stats((select v::uuid from m where k='h'), current_date - 30, current_date);
  raise exception 'TEST FALLITO: statistiche spese al minorenne';
exception when insufficient_privilege then raise notice 'ok  minorenne: niente statistiche spese';
end $$;
do $$ begin
  perform public.get_dashboard_summary_full((select v::uuid from m where k='h'));
  raise exception 'TEST FALLITO: funzione interna chiamabile';
exception when insufficient_privilege then raise notice 'ok  funzioni complete non chiamabili dall''app';
end $$;
do $$ begin
  insert into public.bills (household_id, provider, amount, due_date) values ((select v::uuid from m where k='h'), 'Prova', 1, current_date);
  raise exception 'TEST FALLITO: minorenne inserisce una bolletta';
exception when insufficient_privilege then raise notice 'ok  minorenne: non inserisce bollette';
end $$;

-- notifiche bollette: Elena sì, Franco no
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
insert into public.bills (household_id, provider, amount, due_date)
values ((select v::uuid from m where k='h'), 'Acqua', 30, public.household_today((select v::uuid from m where k='h')) + 20);
reset role;
select pg_temp.check(exists (select 1 from public.notifications where user_id = 'e0000000-0000-0000-0000-000000000002' and type = 'bill_created' and title like '%Acqua%'), 'adulto: notifica nuova bolletta');
select pg_temp.check(not exists (select 1 from public.notifications where user_id = 'f0000000-0000-0000-0000-000000000003' and type like 'bill%' and title like '%Acqua%'), 'minorenne: nessuna notifica di bollette');

-- ricerca dell'adulto trova la bolletta
set role authenticated;
set request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
select pg_temp.check(exists (select 1 from public.global_search((select v::uuid from m where k='h'), 'enel') where kind = 'bill'), 'adulto: ricerca con bollette');
reset role;
\echo TEST MINORENNI SUPERATI
