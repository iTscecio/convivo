-- =====================================================================
-- Convivo · 0008 · Permessi sul Fatto e serie (versione 0.1.4)
-- Un membro segna Fatto (o torna a da fare) solo i turni suoi; gli
-- amministratori anche quelli degli altri, e il turno resta contato a chi
-- era assegnato. Serie di giorni e traguardi per persona.
-- Si può rieseguire senza problemi.
-- =====================================================================

create or replace function public.chore_occurrence_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gam boolean;
  tz text;
begin
  -- Fatto / da fare: i propri turni, oppure qualsiasi turno se amministratore
  if (new.status = 'done') is distinct from (old.status = 'done') then
    if auth.uid() is not null and not public.is_admin(new.household_id)
       and old.assignee_id is distinct from auth.uid() then
      raise exception 'Solo un amministratore può segnare i turni degli altri' using errcode = '42501';
    end if;
  end if;

  if new.status = 'done' and old.status is distinct from 'done' then
    -- il turno resta di chi ce l'aveva; se era libero, di chi lo segna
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
    if auth.uid() is not null and not public.is_admin(new.household_id)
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

-- ---------------------------------------------------------------------
-- Serie e traguardi
-- Un giorno conta se la persona aveva almeno un turno e li ha fatti tutti.
-- I giorni senza turni non interrompono la serie; oggi la interrompe solo
-- se è già passato (un turno di oggi non ancora fatto non conta).
-- ---------------------------------------------------------------------
create or replace function public.get_chore_streaks(p_household_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz text;
  today date;
  m record;
  d record;
  cur int;
  best int;
  run int;
  total int;
  out jsonb := '[]'::jsonb;
  badges jsonb;
begin
  if not public.is_member(p_household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  select timezone into tz from public.households where id = p_household_id;
  today := public.household_today(p_household_id);

  for m in select user_id from public.household_members where household_id = p_household_id loop
    run := 0; best := 0;
    for d in
      select (o.scheduled_at at time zone tz)::date as day,
             count(*) as n,
             count(*) filter (where o.status = 'done') as done
      from public.chore_occurrences o
      where o.household_id = p_household_id and o.assignee_id = m.user_id
        and o.scheduled_at >= now() - interval '400 days'
        and (o.scheduled_at at time zone tz)::date <= today
      group by 1 order by 1
    loop
      if d.done = d.n then
        run := run + 1;
        best := greatest(best, run);
      elsif d.day < today then
        run := 0;
      end if;
    end loop;
    cur := run;

    select count(*) into total from public.chore_occurrences
    where household_id = p_household_id and status = 'done' and completed_by = m.user_id;

    select coalesce(jsonb_agg(b.code order by b.ord), '[]'::jsonb) into badges
    from (values
      (1, 'turni_1', total >= 1), (2, 'turni_10', total >= 10), (3, 'turni_50', total >= 50), (4, 'turni_100', total >= 100),
      (5, 'serie_3', best >= 3), (6, 'serie_7', best >= 7), (7, 'serie_30', best >= 30)
    ) as b(ord, code, ok)
    where b.ok;

    out := out || jsonb_build_array(jsonb_build_object(
      'user_id', m.user_id, 'current', cur, 'best', best, 'total', total, 'badges', badges));
  end loop;
  return out;
end $$;
grant execute on function public.get_chore_streaks(uuid) to authenticated;
