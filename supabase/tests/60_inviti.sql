-- Test: link di invito per più persone. Da eseguire dopo 10_…50_.
\set ON_ERROR_STOP 1
\pset tuples_only on
\o /dev/null
set client_min_messages = warning;
reset role;
insert into auth.users (id, email) values
 ('11000000-0000-0000-0000-000000000001', 'uno@example.com'),
 ('12000000-0000-0000-0000-000000000002', 'due@example.com'),
 ('13000000-0000-0000-0000-000000000003', 'tre@example.com'),
 ('14000000-0000-0000-0000-000000000004', 'quattro@example.com');
create temp table i (k text primary key, v text);
grant all on i to authenticated;
insert into i select 'h', id from public.households where name = 'Casa Turni';
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'TEST FALLITO: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;
set client_min_messages = notice;

set role authenticated;
set request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
insert into i select 'link', token from public.create_invite((select v::uuid from i where k='h'));
insert into i select 'link2', token from public.create_invite((select v::uuid from i where k='h'));

-- due persone entrano con lo stesso link
set request.jwt.claim.sub = '11000000-0000-0000-0000-000000000001';
select pg_temp.check((select is_valid from public.get_invite_preview((select v from i where k='link'))), 'link valido per la prima persona');
select pg_temp.check(public.accept_invite((select v from i where k='link')) = (select v::uuid from i where k='h'), 'prima persona entra');
set request.jwt.claim.sub = '12000000-0000-0000-0000-000000000002';
select pg_temp.check((select is_valid from public.get_invite_preview((select v from i where k='link'))), 'link ancora valido dopo il primo');
select pg_temp.check(public.accept_invite((select v from i where k='link')) = (select v::uuid from i where k='h'), 'seconda persona entra con lo stesso link');
-- la stessa persona che lo riapre non conta due volte
select public.accept_invite((select v from i where k='link'));
reset role;
select pg_temp.check((select uses from public.household_invites where token_hash = encode(extensions.digest((select v from i where k='link'), 'sha256'), 'hex')) = 2,
  'conteggio: 2 persone entrate');
select pg_temp.check((select count(*) from public.household_members where household_id = (select v::uuid from i where k='h')
  and user_id in ('11000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000002')) = 2, 'entrambe sono membri');

-- annullato: non vale più
update public.household_invites set revoked_at = now() where token_hash = encode(extensions.digest((select v from i where k='link'), 'sha256'), 'hex');
set role authenticated;
set request.jwt.claim.sub = '13000000-0000-0000-0000-000000000003';
select pg_temp.check(not (select is_valid from public.get_invite_preview((select v from i where k='link'))), 'link annullato: non valido');
do $$ begin
  perform public.accept_invite((select v from i where k='link'));
  raise exception 'TEST FALLITO: entrato con un link annullato';
exception when raise_exception then
  if sqlerrm like 'TEST FALLITO%' then raise; end if;
  raise notice 'ok  link annullato rifiutato';
end $$;

-- scaduto: non vale più
reset role;
update public.household_invites set expires_at = now() - interval '1 minute' where token_hash = encode(extensions.digest((select v from i where k='link2'), 'sha256'), 'hex');
set role authenticated;
set request.jwt.claim.sub = '14000000-0000-0000-0000-000000000004';
do $$ begin
  perform public.accept_invite((select v from i where k='link2'));
  raise exception 'TEST FALLITO: entrato con un link scaduto';
exception when raise_exception then
  if sqlerrm like 'TEST FALLITO%' then raise; end if;
  raise notice 'ok  link scaduto rifiutato';
end $$;
reset role;
\echo TEST INVITI SUPERATI
