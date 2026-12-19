-- =====================================================================
-- Convivo · 0009 · Scambi, promemoria sul telefono, icone (versione 0.1.5)
-- Si può rieseguire senza problemi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Icone: le faccende passano dalle emoji alle icone disegnate
-- ---------------------------------------------------------------------
update public.chores set icon = case icon
  when '🧽' then 'sparkles' when '🍽️' then 'utensils' when '🧺' then 'washing-machine'
  when '🗑️' then 'trash-2' when '🧹' then 'brush' when '🛁' then 'bath' when '🪴' then 'sprout'
  when '🐾' then 'paw-print' when '🛒' then 'shopping-cart' when '🍳' then 'cooking-pot'
  when '🪟' then 'app-window' when '🛏️' then 'bed-double'
  else icon end
where icon in ('🧽','🍽️','🧺','🗑️','🧹','🛁','🪴','🐾','🛒','🍳','🪟','🛏️');

-- ---------------------------------------------------------------------
-- Scambi di turni
-- ---------------------------------------------------------------------
-- nuovi tipi di notifica
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'chore_assigned', 'chore_due', 'chore_missed', 'chore_swap_request', 'chore_swap_response',
  'bill_created', 'bill_due',
  'appointment_created', 'appointment_upcoming',
  'shopping_item_added', 'task_assigned', 'task_due',
  'document_expiring', 'waste_reminder', 'member_joined'
));

create table if not exists public.chore_swaps (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  -- il turno di chi propone
  from_occ uuid not null references public.chore_occurrences(id) on delete cascade,
  -- il turno chiesto in cambio; vuoto = solo cedere
  to_occ uuid references public.chore_occurrences(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists chore_swaps_to_idx on public.chore_swaps(to_user, status);
create index if not exists chore_swaps_from_idx on public.chore_swaps(from_user, status);
create unique index if not exists chore_swaps_one_pending on public.chore_swaps(from_occ) where status = 'pending';

alter table public.chore_swaps enable row level security;
drop policy if exists chore_swaps_select on public.chore_swaps;
create policy chore_swaps_select on public.chore_swaps for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid() or public.is_admin(household_id));
-- si scrive solo con le funzioni qui sotto
grant select on public.chore_swaps to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.chore_swaps;
exception when others then null; end $$;

-- Il trigger dei turni lascia passare l'assegnazione fatta da uno scambio accettato.
create or replace function public.swap_in_progress() returns boolean
language sql stable set search_path = public as $$ select coalesce(current_setting('convivo.swap', true), '') = 'on' $$;

create or replace function public.chore_occurrence_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gam boolean;
  tz text;
begin
  if (new.status = 'done') is distinct from (old.status = 'done') then
    if auth.uid() is not null and not public.is_admin(new.household_id)
       and old.assignee_id is distinct from auth.uid() then
      raise exception 'Solo un amministratore può segnare i turni degli altri' using errcode = '42501';
    end if;
  end if;

  if new.status = 'done' and old.status is distinct from 'done' then
    new.completed_by := coalesce(new.assignee_id, auth.uid(), new.completed_by);
    new.completed_at := now();
    select coalesce((h.settings ->> 'gamification_enabled')::boolean, false) into gam
    from public.households h where h.id = new.household_id;
    new.points_awarded := case when gam then (select points from public.chores where id = new.chore_id) else 0 end;
  elsif new.status <> 'done' and old.status = 'done' then
    new.completed_by := null;
    new.completed_at := null;
    new.points_awarded := 0;
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    if auth.uid() is not null and not public.is_admin(new.household_id) and not public.swap_in_progress()
       and not (new.assignee_id = auth.uid() or (new.assignee_id is null and old.assignee_id = auth.uid())) then
      raise exception 'Solo un amministratore può dare un turno a un''altra persona' using errcode = '42501';
    end if;
    new.reassigned_from := old.assignee_id;
    new.is_manual_assignment := true;
    if new.status = 'reassigned' then new.status := 'todo'; end if;
  end if;

  if new.scheduled_at is distinct from old.scheduled_at then
    if old.status = 'done' then
      raise exception 'Un turno fatto non si sposta' using errcode = 'P0001';
    end if;
    select timezone into tz from public.households where id = new.household_id;
    new.original_at := coalesce(old.original_at, old.scheduled_at);
    if old.status = 'skipped' or (old.scheduled_at at time zone tz)::date < public.household_today(new.household_id) then
      new.missed_at := coalesce(old.missed_at, now());
    end if;
    if new.status in ('skipped', 'reassigned') then new.status := 'todo'; end if;
  end if;

  if new.status = 'skipped' and old.status is distinct from 'skipped' then
    new.missed_at := coalesce(new.missed_at, now());
  end if;
  return new;
end $$;

-- un turno si può scambiare se è da fare, di oggi o dopo
create or replace function public.swappable(o public.chore_occurrences) returns boolean
language sql stable security definer set search_path = public as $$
  select o.status in ('todo', 'reassigned')
     and (o.scheduled_at at time zone (select timezone from public.households where id = o.household_id))::date
         >= public.household_today(o.household_id)
$$;

create or replace function public.chore_label(p_occ uuid) returns text
language sql stable security definer set search_path = public as $$
  select c.name || ' ' || to_char(o.scheduled_at at time zone h.timezone, 'DD/MM')
  from public.chore_occurrences o join public.chores c on c.id = o.chore_id join public.households h on h.id = o.household_id
  where o.id = p_occ
$$;

create or replace function public.propose_swap(p_from_occ uuid, p_to_user uuid, p_to_occ uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  a public.chore_occurrences;
  b public.chore_occurrences;
  sid uuid;
  me_name text;
begin
  select * into a from public.chore_occurrences where id = p_from_occ;
  if not found or a.assignee_id is distinct from auth.uid() then
    raise exception 'Puoi proporre lo scambio solo di un tuo turno' using errcode = '42501';
  end if;
  if not public.swappable(a) then
    raise exception 'Questo turno non si può più scambiare' using errcode = '22023';
  end if;
  if p_to_user = auth.uid() or not exists (select 1 from public.household_members where household_id = a.household_id and user_id = p_to_user) then
    raise exception 'Scegli un''altra persona della casa' using errcode = '22023';
  end if;
  if p_to_occ is not null then
    select * into b from public.chore_occurrences where id = p_to_occ;
    if not found or b.household_id <> a.household_id or b.assignee_id is distinct from p_to_user or not public.swappable(b) then
      raise exception 'Il turno chiesto in cambio non è valido' using errcode = '22023';
    end if;
  end if;
  if exists (select 1 from public.chore_swaps where from_occ = p_from_occ and status = 'pending') then
    raise exception 'C''è già una richiesta per questo turno' using errcode = '23505';
  end if;

  insert into public.chore_swaps (household_id, from_user, to_user, from_occ, to_occ)
  values (a.household_id, auth.uid(), p_to_user, p_from_occ, p_to_occ)
  returning id into sid;

  select coalesce(nullif(btrim(first_name), ''), 'Qualcuno') into me_name from public.profiles where id = auth.uid();
  perform public.notify(a.household_id, p_to_user, 'chore_swap_request',
    case when p_to_occ is null then me_name || ' ti chiede di prendere ' || public.chore_label(p_from_occ)
         else me_name || ' ti propone uno scambio' end,
    case when p_to_occ is null then null
         else 'Tu fai ' || public.chore_label(p_from_occ) || ', ' || me_name || ' fa ' || public.chore_label(p_to_occ) end,
    'chore_swap', sid, 'swap:' || sid);
  return sid;
end $$;

create or replace function public.respond_swap(p_swap uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = public as $$
declare
  s public.chore_swaps;
  a public.chore_occurrences;
  b public.chore_occurrences;
  me_name text;
begin
  select * into s from public.chore_swaps where id = p_swap for update;
  if not found or s.to_user <> auth.uid() then
    raise exception 'Richiesta non trovata' using errcode = '42501';
  end if;
  if s.status <> 'pending' then
    raise exception 'Richiesta già chiusa' using errcode = '22023';
  end if;
  select * into a from public.chore_occurrences where id = s.from_occ;
  if s.to_occ is not null then select * into b from public.chore_occurrences where id = s.to_occ; end if;

  if p_accept and (a.assignee_id is distinct from s.from_user or not public.swappable(a)
      or (s.to_occ is not null and (b.assignee_id is distinct from s.to_user or not public.swappable(b)))) then
    update public.chore_swaps set status = 'expired', decided_at = now() where id = p_swap;
    raise exception 'Uno dei turni è cambiato o è già passato: lo scambio non vale più' using errcode = '22023';
  end if;

  select coalesce(nullif(btrim(first_name), ''), 'Qualcuno') into me_name from public.profiles where id = auth.uid();

  if p_accept then
    perform set_config('convivo.swap', 'on', true);
    update public.chore_occurrences set assignee_id = s.to_user where id = s.from_occ;
    if s.to_occ is not null then
      update public.chore_occurrences set assignee_id = s.from_user where id = s.to_occ;
    end if;
    perform set_config('convivo.swap', '', true);
    update public.chore_swaps set status = 'accepted', decided_at = now() where id = p_swap;
    -- le notifiche "Nuovo turno" dello scambio restano solo nell'app
    update public.notifications set push_sent_at = now()
    where type = 'chore_assigned' and push_sent_at is null and entity_id in (s.from_occ, s.to_occ);
    perform public.notify(s.household_id, s.from_user, 'chore_swap_response',
      me_name || ' ha accettato', case when s.to_occ is null then 'Ha preso ' || public.chore_label(s.from_occ)
        else 'Scambio fatto: ora fai ' || public.chore_label(s.to_occ) end,
      'chore_swap', s.id, 'swap_ok:' || s.id);
  else
    update public.chore_swaps set status = 'declined', decided_at = now() where id = p_swap;
    perform public.notify(s.household_id, s.from_user, 'chore_swap_response',
      me_name || ' ha rifiutato lo scambio', public.chore_label(s.from_occ), 'chore_swap', s.id, 'swap_no:' || s.id);
  end if;
  -- la richiesta non è più da fare
  update public.notifications set read_at = coalesce(read_at, now()) where dedupe_key = 'swap:' || s.id;
  return case when p_accept then 'accepted' else 'declined' end;
end $$;

create or replace function public.cancel_swap(p_swap uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s public.chore_swaps;
begin
  select * into s from public.chore_swaps where id = p_swap;
  if not found or s.from_user <> auth.uid() then
    raise exception 'Richiesta non trovata' using errcode = '42501';
  end if;
  update public.chore_swaps set status = 'cancelled', decided_at = now() where id = p_swap and status = 'pending';
  delete from public.notifications where dedupe_key = 'swap:' || s.id and read_at is null;
end $$;

revoke execute on function public.propose_swap(uuid, uuid, uuid), public.respond_swap(uuid, boolean), public.cancel_swap(uuid) from public, anon;
grant execute on function public.propose_swap(uuid, uuid, uuid) to authenticated;
grant execute on function public.respond_swap(uuid, boolean) to authenticated;
grant execute on function public.cancel_swap(uuid) to authenticated;
revoke execute on function public.swappable(public.chore_occurrences) from public, anon, authenticated;
revoke execute on function public.chore_label(uuid) from public, anon, authenticated;

-- le richieste scadute (turno passato) si chiudono da sole
create or replace function public.job_expire_swaps() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.chore_swaps s set status = 'expired', decided_at = now()
  from public.chore_occurrences o
  where s.status = 'pending' and o.id = s.from_occ and not public.swappable(o);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.job_expire_swaps() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Promemoria sul telefono (notifiche push)
-- ---------------------------------------------------------------------
create table if not exists public.push_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  morning boolean not null default true,
  evening boolean not null default true,
  assigned boolean not null default true,
  swaps boolean not null default true,
  morning_at time not null default '08:00',
  evening_at time not null default '20:00',
  last_morning date,
  last_evening date,
  updated_at timestamptz not null default now()
);
alter table public.push_prefs enable row level security;
drop policy if exists push_prefs_own on public.push_prefs;
create policy push_prefs_own on public.push_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_prefs to authenticated;


-- Cosa mandare adesso. La usa solo la funzione push (chiave di servizio).
create or replace function public.push_jobs() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  out jsonb := '[]'::jsonb;
  r record;
  m record;
  tz text;
  loc timestamp;
  names text;
  n int;
begin
  -- 1. subito: turno ricevuto a mano (assegnato o estratto) e scambi
  for r in
    select nt.id, nt.user_id, nt.type, nt.title, coalesce(nt.body, '') as body
    from public.notifications nt
    left join public.push_prefs pp on pp.user_id = nt.user_id
    left join public.chore_occurrences o on nt.type = 'chore_assigned' and o.id = nt.entity_id
    where nt.push_sent_at is null and nt.created_at > now() - interval '1 hour'
      and ((nt.type = 'chore_assigned' and coalesce(pp.assigned, true) and coalesce(o.is_manual_assignment, false))
        or (nt.type in ('chore_swap_request', 'chore_swap_response') and coalesce(pp.swaps, true)))
  loop
    out := out || coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth_key,
        'title', r.title, 'body', r.body, 'url', '/turni', 'tag', r.type || ':' || r.id))
      from public.push_subscriptions s where s.user_id = r.user_id), '[]'::jsonb);
  end loop;
  update public.notifications set push_sent_at = now()
  where push_sent_at is null and type in ('chore_assigned', 'chore_swap_request', 'chore_swap_response');

  -- 2. mattina e sera, all'ora scelta (nel fuso della casa), una volta al giorno
  for m in
    select hm.user_id, hm.household_id, h.timezone,
           coalesce(pp.morning, true) as morning, coalesce(pp.evening, true) as evening,
           coalesce(pp.morning_at, '08:00') as morning_at, coalesce(pp.evening_at, '20:00') as evening_at,
           pp.last_morning, pp.last_evening
    from public.household_members hm
    join public.households h on h.id = hm.household_id
    left join public.push_prefs pp on pp.user_id = hm.user_id
    where exists (select 1 from public.push_subscriptions s where s.user_id = hm.user_id)
  loop
    loc := now() at time zone m.timezone;

    if m.morning and loc::time >= m.morning_at and loc::time < m.morning_at + interval '3 hours'
       and m.last_morning is distinct from loc::date then
      select count(*), string_agg(c.name, ', ' order by o.scheduled_at) into n, names
      from public.chore_occurrences o join public.chores c on c.id = o.chore_id
      where o.household_id = m.household_id and o.assignee_id = m.user_id
        and o.status in ('todo', 'reassigned') and (o.scheduled_at at time zone m.timezone)::date = loc::date;
      if n > 0 then
        out := out || coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth_key,
          'title', case when n = 1 then 'Oggi hai un turno' else 'Oggi hai ' || n || ' turni' end, 'body', names,
          'url', '/turni', 'tag', 'mattina')) from public.push_subscriptions s where s.user_id = m.user_id), '[]'::jsonb);
      end if;
      insert into public.push_prefs (user_id, last_morning) values (m.user_id, loc::date)
      on conflict (user_id) do update set last_morning = excluded.last_morning;
    end if;

    if m.evening and loc::time >= m.evening_at and loc::time < m.evening_at + interval '3 hours'
       and m.last_evening is distinct from loc::date then
      select count(*), string_agg(c.name, ', ' order by o.scheduled_at) into n, names
      from public.chore_occurrences o join public.chores c on c.id = o.chore_id
      where o.household_id = m.household_id and o.assignee_id = m.user_id
        and o.status in ('todo', 'reassigned') and (o.scheduled_at at time zone m.timezone)::date = loc::date;
      if n > 0 then
        out := out || coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth_key,
          'title', case when n = 1 then 'Ti resta un turno' else 'Ti restano ' || n || ' turni' end, 'body', names,
          'url', '/turni', 'tag', 'sera')) from public.push_subscriptions s where s.user_id = m.user_id), '[]'::jsonb);
      end if;
      insert into public.push_prefs (user_id, last_evening) values (m.user_id, loc::date)
      on conflict (user_id) do update set last_evening = excluded.last_evening;
    end if;
  end loop;
  return out;
end $$;
revoke execute on function public.push_jobs() from public, anon, authenticated;
grant execute on function public.push_jobs() to service_role;

-- chiavi per la funzione push, dalla cassaforte (vault)
create or replace function public.push_config() returns jsonb
language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  execute $q$select jsonb_build_object(
    'public', (select decrypted_secret from vault.decrypted_secrets where name = 'convivo_vapid_public'),
    'private', (select decrypted_secret from vault.decrypted_secrets where name = 'convivo_vapid_private'),
    'secret', (select decrypted_secret from vault.decrypted_secrets where name = 'convivo_push_secret'))$q$ into res;
  return res;
end $$;
revoke execute on function public.push_config() from public, anon, authenticated;
grant execute on function public.push_config() to service_role;

create or replace function public.push_forget(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint
$$;
revoke execute on function public.push_forget(text) from public, anon, authenticated;
grant execute on function public.push_forget(text) to service_role;

-- chiama la funzione push (in sottofondo, con pg_net)
do $$ begin
  create extension if not exists pg_net;
exception when others then raise notice 'pg_net non disponibile: promemoria spenti';
end $$;

create or replace function public.push_kick() returns void
language plpgsql security definer set search_path = public as $$
declare
  sec text;
  url text;
begin
  -- non deve mai bloccare chi scrive: se manca qualcosa, non fa niente
  begin
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'convivo_push_secret'$q$ into sec;
    execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'convivo_push_url'$q$ into url;
    if sec is null or url is null then return; end if;
    execute $q$select net.http_post(url := $1, body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-convivo-secret', $2),
      timeout_milliseconds := 10000)$q$ using url, sec;
  exception when others then
    return;
  end;
end $$;
revoke execute on function public.push_kick() from public, anon, authenticated;

-- subito per turni ricevuti e scambi
create or replace function public.notifications_push_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type in ('chore_assigned', 'chore_swap_request', 'chore_swap_response') then
    perform public.push_kick();
  end if;
  return null;
end $$;
revoke execute on function public.notifications_push_after_insert() from public, anon, authenticated;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function public.notifications_push_after_insert();

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('convivo-push', '*/5 * * * *', 'select public.push_kick()');
    perform cron.schedule('convivo-swaps-expire', '7 * * * *', 'select public.job_expire_swaps()');
  end if;
end $$;
