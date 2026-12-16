-- =====================================================================
-- Convivo · 0006 · Turni (versione 0.1.2)
-- Lista libera, giro a settimana, chi può assegnare, spostare un turno,
-- Non fatto automatico a fine giornata, salvataggio unico e statistiche.
-- Si può rieseguire senza problemi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Nuove colonne
-- ---------------------------------------------------------------------
alter table public.chores
  add column if not exists assign_mode text not null default 'rotation',
  add column if not exists rotation_period text not null default 'occurrence';

do $$ begin
  alter table public.chores add constraint chores_assign_mode_chk check (assign_mode in ('rotation', 'free'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.chores add constraint chores_rotation_period_chk check (rotation_period in ('occurrence', 'week'));
exception when duplicate_object then null; end $$;

alter table public.chore_occurrences
  -- quando è diventato Non fatto (resta anche se poi viene spostato)
  add column if not exists missed_at timestamptz,
  -- data prevista in origine, se il turno è stato spostato
  add column if not exists original_at timestamptz;

create index if not exists chore_occ_missed_idx on public.chore_occurrences(household_id, missed_at) where missed_at is not null;

-- ---------------------------------------------------------------------
-- Generazione delle occorrenze
-- ---------------------------------------------------------------------
create or replace function public.generate_chore_occurrences(p_chore_id uuid, p_until date default null)
returns int
language plpgsql security definer set search_path = public as $$
declare
  c public.chores;
  tz text;
  horizon date;
  start_local timestamp;
  from_d date;
  d date;
  ts timestamptz;
  wk_from timestamptz;
  wk_to timestamptz;
  members uuid[];
  last_assignee uuid;
  next_assignee uuid;
  idx int;
  n int;
  inserted int := 0;
begin
  select * into c from public.chores where id = p_chore_id;
  if not found or not c.is_active then return 0; end if;

  if auth.uid() is not null and not public.is_member(c.household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;

  select timezone, coalesce((settings ->> 'occurrence_horizon_days')::int, 60)
    into tz, idx from public.households where id = c.household_id;
  horizon := coalesce(p_until, public.household_today(c.household_id) + idx);
  start_local := c.starts_at at time zone tz;
  from_d := greatest(start_local::date, public.household_today(c.household_id) - 1);

  select array_agg(user_id order by position) into members
  from public.chore_rotation_members where chore_id = c.id;
  n := coalesce(array_length(members, 1), 0);

  for d in select * from public.recurrence_dates(c.recurrence, start_local::date, from_d, horizon) loop
    ts := (d + start_local::time) at time zone tz;
    -- già presente, oppure spostato altrove da questa data
    continue when exists (select 1 from public.chore_occurrences
                          where chore_id = c.id and (scheduled_at = ts or original_at = ts));

    next_assignee := null;

    if c.assign_mode = 'free' then
      next_assignee := null;

    elsif n = 0 then
      next_assignee := c.default_assignee_id;

    else
      -- giro a settimana: chi ha già un turno di questa faccenda nella stessa settimana
      if c.rotation_period = 'week' then
        wk_from := (date_trunc('week', d)::date)::timestamp at time zone tz;
        wk_to := wk_from + interval '7 days';
        select assignee_id into next_assignee from public.chore_occurrences
        where chore_id = c.id and scheduled_at >= wk_from and scheduled_at < wk_to
          and assignee_id is not null and not is_manual_assignment
          and assignee_id = any(members)
        order by scheduled_at limit 1;
      else
        wk_from := ts;
      end if;

      if next_assignee is null then
        if c.rotation_mode = 'balanced' then
          -- chi ha meno carico negli ultimi 7 giorni (punti di tutti i turni della casa)
          select m.uid into next_assignee
          from unnest(members) with ordinality as m(uid, pos)
          left join lateral (
            select coalesce(sum(greatest(ch.points, 1)), 0) as load
            from public.chore_occurrences o join public.chores ch on ch.id = o.chore_id
            where o.household_id = c.household_id and o.assignee_id = m.uid
              and o.status <> 'skipped'
              and o.scheduled_at between wk_from - interval '7 days' and ts + interval '12 hours'
          ) l on true
          order by l.load, m.pos
          limit 1;
        else
          -- a turno: il successivo di chi l'ha avuto l'ultima volta (prima di questa settimana, se a settimana)
          select assignee_id into last_assignee from public.chore_occurrences
          where chore_id = c.id and scheduled_at < wk_from and assignee_id = any(members)
          order by scheduled_at desc limit 1;
          idx := array_position(members, last_assignee);
          next_assignee := members[case when idx is null then 1 else (idx % n) + 1 end];
        end if;
      end if;
    end if;

    insert into public.chore_occurrences (household_id, chore_id, scheduled_at, assignee_id)
    values (c.household_id, c.id, ts, next_assignee)
    on conflict (chore_id, scheduled_at) do nothing;
    inserted := inserted + 1;
  end loop;

  return inserted;
end $$;

-- Cancella le occorrenze future non toccate a mano, per rigenerarle.
create or replace function public.clear_future_chore_occurrences(p_chore_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.chore_occurrences
  where chore_id = p_chore_id
    and scheduled_at >= (select (public.household_today(c.household_id)::timestamp at time zone h.timezone)
                         from public.chores c join public.households h on h.id = c.household_id
                         where c.id = p_chore_id)
    and status in ('todo', 'reassigned')
    and not is_manual_assignment
    and original_at is null
$$;
revoke execute on function public.clear_future_chore_occurrences(uuid) from public, anon, authenticated;

create or replace function public.regenerate_chore(p_chore_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  select household_id into hid from public.chores where id = p_chore_id;
  if hid is null or not public.is_member(hid) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  perform public.clear_future_chore_occurrences(p_chore_id);
  return public.generate_chore_occurrences(p_chore_id);
end $$;

create or replace function public.chores_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.generate_chore_occurrences(new.id);
  elsif new.starts_at is distinct from old.starts_at
     or new.recurrence is distinct from old.recurrence
     or new.rotation_mode is distinct from old.rotation_mode
     or new.assign_mode is distinct from old.assign_mode
     or new.rotation_period is distinct from old.rotation_period
     or new.default_assignee_id is distinct from old.default_assignee_id
     or new.is_active is distinct from old.is_active then
    perform public.clear_future_chore_occurrences(new.id);
    perform public.generate_chore_occurrences(new.id);
  end if;
  return null;
end $$;

create or replace function public.chore_rotation_after_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid := coalesce(new.chore_id, old.chore_id);
begin
  perform public.clear_future_chore_occurrences(cid);
  perform public.generate_chore_occurrences(cid);
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Fatto, assegnazione e spostamento di un turno
-- ---------------------------------------------------------------------
create or replace function public.chore_occurrence_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gam boolean;
  tz text;
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    new.completed_by := coalesce(auth.uid(), new.completed_by);
    new.completed_at := now();
    select coalesce((h.settings ->> 'gamification_enabled')::boolean, false) into gam
    from public.households h where h.id = new.household_id;
    new.points_awarded := case when gam then (select points from public.chores where id = new.chore_id) else 0 end;
  elsif new.status <> 'done' and old.status = 'done' then
    new.completed_by := null;
    new.completed_at := null;
    new.points_awarded := 0;
  end if;

  -- assegnazione: ognuno può prendersi un turno (o lasciarne uno suo);
  -- darlo a un'altra persona è da amministratore
  if new.assignee_id is distinct from old.assignee_id then
    if auth.uid() is not null and not public.is_admin(new.household_id)
       and not (new.assignee_id = auth.uid() or (new.assignee_id is null and old.assignee_id = auth.uid())) then
      raise exception 'Solo un amministratore può dare un turno a un''altra persona' using errcode = '42501';
    end if;
    new.reassigned_from := old.assignee_id;
    new.is_manual_assignment := true;
    if new.status = 'reassigned' then new.status := 'todo'; end if;
  end if;

  -- spostamento: chiunque; un Non fatto torna da fare ma resta contato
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

  -- diventato Non fatto adesso
  if new.status = 'skipped' and old.status is distinct from 'skipped' then
    new.missed_at := coalesce(new.missed_at, now());
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Non fatto automatico: a fine giornata (nel fuso della casa)
-- ---------------------------------------------------------------------
create or replace function public.job_mark_missed_chores() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.chore_occurrences o
  set status = 'skipped', missed_at = coalesce(o.missed_at, now())
  from public.households h
  where h.id = o.household_id
    and o.status in ('todo', 'reassigned', 'in_progress')
    and (o.scheduled_at at time zone h.timezone)::date < (now() at time zone h.timezone)::date;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.job_mark_missed_chores() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('convivo-chores-missed', '5 * * * *', 'select public.job_mark_missed_chores()');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Salvataggio di una faccenda in un colpo solo (dati + persone del giro)
-- ---------------------------------------------------------------------
create or replace function public.save_chore(
  p_household_id uuid,
  p_chore_id uuid,
  p_name text,
  p_icon text,
  p_starts_at timestamptz,
  p_recurrence jsonb,
  p_assign_mode text,
  p_rotation_period text,
  p_rotation_mode public.rotation_mode,
  p_points int,
  p_people uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  cid uuid := p_chore_id;
  people uuid[] := case when p_assign_mode = 'free' then '{}'::uuid[] else coalesce(p_people, '{}') end;
  i int;
begin
  if not public.is_member(p_household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  if p_assign_mode not in ('rotation', 'free') or p_rotation_period not in ('occurrence', 'week') then
    raise exception 'Valori non validi' using errcode = '22023';
  end if;
  if p_assign_mode = 'rotation' and coalesce(array_length(people, 1), 0) = 0 then
    raise exception 'Scegli almeno una persona per il giro' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(people) u
             where not exists (select 1 from public.household_members m where m.household_id = p_household_id and m.user_id = u)) then
    raise exception 'Persona non della casa' using errcode = '22023';
  end if;

  if cid is null then
    -- creata spenta: le occorrenze partono quando il giro è pronto
    insert into public.chores (household_id, name, icon, starts_at, recurrence, assign_mode, rotation_period,
                               rotation_mode, points, is_active, created_by)
    values (p_household_id, btrim(p_name), p_icon, p_starts_at, p_recurrence, p_assign_mode, p_rotation_period,
            case when p_assign_mode = 'free' then 'none' else p_rotation_mode end, greatest(0, least(p_points, 100)), false, auth.uid())
    returning id into cid;
  else
    if not exists (select 1 from public.chores where id = cid and household_id = p_household_id) then
      raise exception 'Faccenda non trovata' using errcode = 'P0002';
    end if;
    update public.chores set is_active = false where id = cid;
    update public.chores set name = btrim(p_name), icon = p_icon, starts_at = p_starts_at, recurrence = p_recurrence,
      assign_mode = p_assign_mode, rotation_period = p_rotation_period,
      rotation_mode = case when p_assign_mode = 'free' then 'none' else p_rotation_mode end,
      points = greatest(0, least(p_points, 100))
    where id = cid;
    delete from public.chore_rotation_members where chore_id = cid;
  end if;

  for i in 1 .. coalesce(array_length(people, 1), 0) loop
    insert into public.chore_rotation_members (household_id, chore_id, user_id, position)
    values (p_household_id, cid, people[i], i)
    on conflict (chore_id, user_id) do update set position = excluded.position;
  end loop;

  -- accesa: rigenera le occorrenze future
  update public.chores set is_active = true where id = cid;
  return cid;
end $$;

-- Sposta un turno a un altro giorno (stessa ora). Se quel giorno c'è già
-- lo stesso turno, va un minuto dopo: così due turni restano distinti.
create or replace function public.move_chore_occurrence(p_id uuid, p_day date) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  o public.chore_occurrences;
  tz text;
  ts timestamptz;
begin
  select * into o from public.chore_occurrences where id = p_id;
  if not found or not public.is_member(o.household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  if p_day < public.household_today(o.household_id) then
    raise exception 'Scegli oggi o un giorno che deve ancora venire' using errcode = '22023';
  end if;
  select timezone into tz from public.households where id = o.household_id;
  ts := (p_day + (o.scheduled_at at time zone tz)::time) at time zone tz;
  while exists (select 1 from public.chore_occurrences where chore_id = o.chore_id and scheduled_at = ts and id <> o.id) loop
    ts := ts + interval '1 minute';
  end loop;
  update public.chore_occurrences set scheduled_at = ts where id = p_id;
  return ts;
end $$;
grant execute on function public.move_chore_occurrence(uuid, date) to authenticated;

-- Una faccenda eliminata si spegne: lo storico resta per le statistiche.
create or replace function public.archive_chore(p_chore_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c public.chores;
begin
  select * into c from public.chores where id = p_chore_id;
  if not found or not public.can_delete(c.household_id, c.created_by) then
    raise exception 'Solo chi l''ha creata o un amministratore può eliminarla' using errcode = '42501';
  end if;
  update public.chores set is_active = false where id = p_chore_id;
  delete from public.chore_occurrences
  where chore_id = p_chore_id and status in ('todo', 'reassigned')
    and scheduled_at >= (public.household_today(c.household_id)::timestamp
                         at time zone (select timezone from public.households where id = c.household_id));
end $$;

-- ---------------------------------------------------------------------
-- Statistiche dei turni: classifica e faccende trascurate
-- ---------------------------------------------------------------------
create or replace function public.get_chore_stats(p_household_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tz text;
begin
  if not public.is_member(p_household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  select timezone into tz from public.households where id = p_household_id;
  return jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'done', s.done, 'missed', s.missed, 'points', s.points))
      from public.household_members m
      cross join lateral (
        select
          count(*) filter (where o.status = 'done' and o.completed_by = m.user_id) as done,
          count(*) filter (where o.missed_at is not null and o.assignee_id = m.user_id) as missed,
          coalesce(sum(o.points_awarded) filter (where o.status = 'done' and o.completed_by = m.user_id), 0) as points
        from public.chore_occurrences o
        where o.household_id = p_household_id
          and (coalesce(o.original_at, o.scheduled_at) at time zone tz)::date between p_from and p_to
      ) s
      where m.household_id = p_household_id
    ), '[]'::jsonb),
    'neglected', coalesce((
      select jsonb_agg(x order by (x ->> 'missed')::int + (x ->> 'left_free')::int desc, x ->> 'name')
      from (
        select jsonb_build_object('chore_id', c.id, 'name', c.name, 'icon', c.icon,
          'missed', count(*) filter (where o.assignee_id is not null),
          'left_free', count(*) filter (where o.assignee_id is null)) as x
        from public.chore_occurrences o join public.chores c on c.id = o.chore_id
        where o.household_id = p_household_id and o.missed_at is not null
          and (coalesce(o.original_at, o.scheduled_at) at time zone tz)::date between p_from and p_to
        group by c.id, c.name, c.icon
        order by count(*) desc
        limit 5
      ) t
    ), '[]'::jsonb)
  );
end $$;

grant execute on function public.save_chore(uuid, uuid, text, text, timestamptz, jsonb, text, text, public.rotation_mode, int, uuid[]) to authenticated;
grant execute on function public.archive_chore(uuid) to authenticated;
grant execute on function public.get_chore_stats(uuid, date, date) to authenticated;
