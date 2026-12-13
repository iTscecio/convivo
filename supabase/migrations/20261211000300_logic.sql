-- =====================================================================
-- Convivo · 0003 · Logica: ricorrenze, generazione occorrenze, rotazione,
-- stati derivati, trigger, notifiche, storico, agenda, ricerca, statistiche.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Espansione di una ricorrenza in date locali (nel fuso del nucleo).
-- Restituisce le date (giorni) a partire da p_start, comprese tra p_from e p_to.
-- ---------------------------------------------------------------------
create or replace function public.recurrence_dates(
  r jsonb, p_start date, p_from date, p_to date
) returns setof date
language plpgsql immutable as $$
declare
  freq text := r ->> 'freq';
  step int := coalesce((r ->> 'interval')::int, 1);
  until_d date := least(p_to, coalesce((r ->> 'until')::date, p_to));
  max_count int := (r ->> 'count')::int;
  wd int[];
  md int;
  n int := 0;
  produced int := 0;
  d date;
  base date;
  w int;
begin
  if r is null then
    if p_start between p_from and p_to then return next p_start; end if;
    return;
  end if;

  if freq = 'weekly' then
    select coalesce(array_agg(x::int order by x::int), array[extract(isodow from p_start)::int])
      into wd from jsonb_array_elements_text(r -> 'by_weekday') x;
  end if;
  md := coalesce((r ->> 'by_monthday')::int, extract(day from p_start)::int);

  loop
    if freq = 'daily' then
      d := p_start + n * step;
      exit when d > until_d;
      produced := produced + 1;
      exit when max_count is not null and produced > max_count;
      if d >= p_from then return next d; end if;

    elsif freq = 'weekly' then
      base := date_trunc('week', p_start)::date + n * 7 * step;   -- lunedì della settimana
      exit when base > until_d;
      foreach w in array wd loop
        d := base + (w - 1);
        continue when d < p_start;
        exit when d > until_d;
        produced := produced + 1;
        if max_count is not null and produced > max_count then return; end if;
        if d >= p_from then return next d; end if;
      end loop;

    elsif freq = 'monthly' then
      base := (date_trunc('month', p_start) + make_interval(months => n * step))::date;
      exit when base > until_d;
      d := base + (least(md, extract(day from (base + interval '1 month - 1 day'))::int) - 1);
      if d >= p_start and d <= until_d then
        produced := produced + 1;
        exit when max_count is not null and produced > max_count;
        if d >= p_from then return next d; end if;
      end if;

    elsif freq = 'yearly' then
      d := (p_start + make_interval(years => n * step))::date;
      exit when d > until_d;
      produced := produced + 1;
      exit when max_count is not null and produced > max_count;
      if d >= p_from then return next d; end if;
    else
      return;
    end if;

    n := n + 1;
    exit when n > 5000;   -- protezione
  end loop;
end $$;

-- Prossima data dopo p_after (per attività ricorrenti).
create or replace function public.recurrence_next_date(r jsonb, p_start date, p_after date)
returns date language sql immutable as $$
  select d from public.recurrence_dates(r, p_start, p_after + 1, p_after + 3660) d order by d limit 1
$$;

-- Data locale "oggi" nel fuso del nucleo.
create or replace function public.household_today(hid uuid) returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select timezone from public.households where id = hid), 'Europe/Rome'))::date
$$;

-- ---------------------------------------------------------------------
-- Generazione occorrenze dei turni con rotazione automatica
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
  members uuid[];
  last_assignee uuid;
  next_assignee uuid;
  idx int;
  inserted int := 0;
begin
  select * into c from public.chores where id = p_chore_id;
  if not found or not c.is_active then return 0; end if;

  -- chi chiama dal client deve essere membro; i job interni girano senza utente
  if auth.uid() is not null and not public.is_member(c.household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;

  select timezone, coalesce((settings ->> 'occurrence_horizon_days')::int, 60)
    into tz, idx from public.households where id = c.household_id;
  horizon := coalesce(p_until, public.household_today(c.household_id) + idx);
  start_local := c.starts_at at time zone tz;
  -- non generare il passato (oltre ieri) per definizioni nuove
  from_d := greatest(start_local::date, public.household_today(c.household_id) - 1);

  select array_agg(user_id order by position) into members
  from public.chore_rotation_members where chore_id = c.id;

  for d in select * from public.recurrence_dates(c.recurrence, start_local::date, from_d, horizon) loop
    ts := (d + start_local::time) at time zone tz;
    continue when exists (select 1 from public.chore_occurrences where chore_id = c.id and scheduled_at = ts);

    next_assignee := c.default_assignee_id;

    if c.rotation_mode = 'round_robin' and coalesce(array_length(members, 1), 0) > 0 then
      select assignee_id into last_assignee from public.chore_occurrences
      where chore_id = c.id and scheduled_at < ts and assignee_id is not null
      order by scheduled_at desc limit 1;
      idx := array_position(members, last_assignee);
      next_assignee := members[case when idx is null then 1 else (idx % array_length(members, 1)) + 1 end];

    elsif c.rotation_mode = 'balanced' and coalesce(array_length(members, 1), 0) > 0 then
      -- chi ha meno carico (punti di tutti i turni del nucleo) negli ultimi 7 giorni
      -- e nello stesso giorno, così due turni bilanciati non cadono sulla stessa persona
      select m.uid into next_assignee
      from unnest(members) with ordinality as m(uid, pos)
      left join lateral (
        select coalesce(sum(greatest(ch.points, 1)), 0) as load
        from public.chore_occurrences o join public.chores ch on ch.id = o.chore_id
        where o.household_id = c.household_id and o.assignee_id = m.uid
          and o.status <> 'skipped'
          and o.scheduled_at between ts - interval '7 days' and ts + interval '12 hours'
      ) l on true
      order by l.load, m.pos
      limit 1;
    end if;

    insert into public.chore_occurrences (household_id, chore_id, scheduled_at, assignee_id)
    values (c.household_id, c.id, ts, next_assignee)
    on conflict (chore_id, scheduled_at) do nothing;
    inserted := inserted + 1;
  end loop;

  return inserted;
end $$;

-- Quando si modifica un turno, rigenera le occorrenze future non toccate.
create or replace function public.regenerate_chore(p_chore_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  select household_id into hid from public.chores where id = p_chore_id;
  if hid is null or not public.is_member(hid) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  delete from public.chore_occurrences
  where chore_id = p_chore_id and scheduled_at > now()
    and status = 'todo' and not is_manual_assignment;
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
     or new.default_assignee_id is distinct from old.default_assignee_id
     or new.is_active is distinct from old.is_active then
    delete from public.chore_occurrences
    where chore_id = new.id and scheduled_at > now() and status = 'todo' and not is_manual_assignment;
    perform public.generate_chore_occurrences(new.id);
  end if;
  return null;
end $$;
create trigger chores_generate after insert or update on public.chores
  for each row execute function public.chores_after_write();

-- Cambiano le persone in rotazione: riassegna le occorrenze future non toccate.
create or replace function public.chore_rotation_after_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid := coalesce(new.chore_id, old.chore_id);
begin
  delete from public.chore_occurrences
  where chore_id = cid and scheduled_at > now() - interval '12 hours'
    and status = 'todo' and not is_manual_assignment;
  perform public.generate_chore_occurrences(cid);
  return null;
end $$;
create trigger chore_rotation_regenerate after insert or delete on public.chore_rotation_members
  for each row execute function public.chore_rotation_after_change();

-- Completamento / riassegnazione: registra automaticamente chi e quando.
create or replace function public.chore_occurrence_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gam boolean;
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

  if new.assignee_id is distinct from old.assignee_id then
    new.reassigned_from := old.assignee_id;
    new.is_manual_assignment := true;
    if new.status = 'todo' and old.assignee_id is not null then
      new.status := 'reassigned';
    end if;
  end if;
  return new;
end $$;
create trigger chore_occurrences_status before update on public.chore_occurrences
  for each row execute function public.chore_occurrence_before_update();

-- ---------------------------------------------------------------------
-- Bollette: stato derivato e serie ricorrenti
-- ---------------------------------------------------------------------
create or replace view public.bills_with_status
with (security_invoker = true) as
select
  b.*,
  coalesce(p.paid, 0)::numeric(12,2) as paid_amount,
  p.last_paid_on,
  case
    when coalesce(p.paid, 0) >= b.amount and b.amount > 0 then 'paid'
    when b.amount = 0 and p.paid is not null then 'paid'
    when b.due_date < public.household_today(b.household_id) then 'overdue'
    when b.due_date <= public.household_today(b.household_id)
         + coalesce((h.settings ->> 'bill_due_soon_days')::int, 7) then 'due_soon'
    else 'to_pay'
  end as status
from public.bills b
join public.households h on h.id = b.household_id
left join lateral (
  select sum(amount) as paid, max(paid_on) as last_paid_on
  from public.bill_payments bp where bp.bill_id = b.id
) p on true;

create or replace function public.generate_bill_series(p_series_id uuid, p_until date default null)
returns int
language plpgsql security definer set search_path = public as $$
declare
  s public.bill_series;
  d date;
  n int := 0;
  rc int;
begin
  select * into s from public.bill_series where id = p_series_id;
  if not found or not s.is_active then return 0; end if;
  if auth.uid() is not null and not public.is_member(s.household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  for d in select * from public.recurrence_dates(
      s.recurrence, s.first_due_date,
      greatest(s.first_due_date, public.household_today(s.household_id) - 1),
      coalesce(p_until, public.household_today(s.household_id) + 62)) loop
    insert into public.bills (household_id, series_id, provider, category_id, amount, is_estimate,
                              due_date, responsible_id, payment_method, created_by)
    values (s.household_id, s.id, s.provider, s.category_id, coalesce(s.expected_amount, 0), true,
            d, s.responsible_id, s.payment_method, s.created_by)
    on conflict (series_id, due_date) do nothing;
    get diagnostics rc = row_count;
    n := n + rc;
  end loop;
  return n;
end $$;

create or replace function public.bill_series_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    -- rimuove le bollette stimate future non ancora toccate, poi rigenera
    delete from public.bills b
    where b.series_id = new.id and b.is_estimate and b.due_date > public.household_today(new.household_id)
      and not exists (select 1 from public.bill_payments p where p.bill_id = b.id);
  end if;
  perform public.generate_bill_series(new.id);
  return null;
end $$;
create trigger bill_series_generate after insert or update on public.bill_series
  for each row execute function public.bill_series_after_write();

-- ---------------------------------------------------------------------
-- Attività: stato completato e ricorrenza "alla chiusura"
-- ---------------------------------------------------------------------
create or replace function public.task_before_update() returns trigger
language plpgsql as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    new.completed_by := coalesce(auth.uid(), new.completed_by);
    new.completed_at := now();
  elsif new.status <> 'done' and old.status = 'done' then
    new.completed_by := null;
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger tasks_status before update on public.tasks
  for each row execute function public.task_before_update();

create or replace function public.task_after_complete() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tz text;
  local_due timestamp;
  next_d date;
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.recurrence is not null
     and not exists (select 1 from public.tasks where previous_task_id = new.id) then
    select timezone into tz from public.households where id = new.household_id;
    local_due := new.due_at at time zone tz;
    next_d := public.recurrence_next_date(new.recurrence, local_due::date, local_due::date);
    if next_d is not null then
      insert into public.tasks (household_id, title, description, category_id, due_at, priority,
        assignee_id, recurrence, previous_task_id, remind_minutes_before, notes, created_by)
      values (new.household_id, new.title, new.description, new.category_id,
        (next_d + local_due::time) at time zone tz, new.priority, new.assignee_id,
        new.recurrence, new.id, new.remind_minutes_before, new.notes, new.created_by);
    end if;
  end if;
  return null;
end $$;
create trigger tasks_recur after update on public.tasks
  for each row execute function public.task_after_complete();

-- ---------------------------------------------------------------------
-- Spesa: spunta, storico acquisti, catalogo
-- ---------------------------------------------------------------------
create or replace function public.shopping_item_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  -- collega (o crea) il prodotto nel catalogo del nucleo
  if new.product_id is null then
    insert into public.shopping_products (household_id, name, category_id, default_unit)
    values (new.household_id, btrim(new.name), new.category_id, new.unit)
    on conflict (household_id, public.search_norm(name)) do update set name = public.shopping_products.name
    returning id into pid;
    new.product_id := pid;
  end if;

  if tg_op = 'UPDATE' then
    if new.is_checked and not old.is_checked then
      new.checked_by := coalesce(auth.uid(), new.checked_by);
      new.checked_at := now();
    elsif not new.is_checked and old.is_checked then
      new.checked_by := null;
      new.checked_at := null;
    end if;
  end if;
  return new;
end $$;
create trigger shopping_items_before before insert or update on public.shopping_items
  for each row execute function public.shopping_item_before_write();

create or replace function public.shopping_item_after_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_checked and not old.is_checked then
    insert into public.shopping_purchases (household_id, list_id, product_id, name, quantity, unit, price, purchased_by)
    values (new.household_id, new.list_id, new.product_id, new.name, new.quantity, new.unit, new.expected_price, new.checked_by);
    update public.shopping_products
    set purchase_count = purchase_count + 1, last_purchased_at = now(),
        last_price = coalesce(new.expected_price, last_price)
    where id = new.product_id;
  end if;
  return null;
end $$;
create trigger shopping_items_after_check after update on public.shopping_items
  for each row execute function public.shopping_item_after_check();

-- Aggiunge a una lista gli articoli di una lista riutilizzabile.
create or replace function public.apply_shopping_template(p_template_id uuid, p_list_id uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  hid uuid;
  n int;
begin
  select household_id into hid from public.shopping_templates where id = p_template_id;
  if hid is null or not public.is_member(hid)
     or not exists (select 1 from public.shopping_lists where id = p_list_id and household_id = hid) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  insert into public.shopping_items (household_id, list_id, name, quantity, unit, category_id, added_by)
  select hid, p_list_id, ti.name, ti.quantity, ti.unit, ti.category_id, auth.uid()
  from public.shopping_template_items ti
  where ti.template_id = p_template_id
    and not exists (
      select 1 from public.shopping_items si
      where si.list_id = p_list_id and not si.is_checked and public.search_norm(si.name) = public.search_norm(ti.name));
  get diagnostics n = row_count;
  return n;
end $$;

-- Svuota gli articoli già presi da una lista (restano nello storico acquisti).
create or replace function public.clear_checked_items(p_list_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare hid uuid; n int;
begin
  select household_id into hid from public.shopping_lists where id = p_list_id;
  if hid is null or not public.is_member(hid) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  delete from public.shopping_items where list_id = p_list_id and is_checked;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Collegamenti documenti: l'entità deve esistere nello stesso nucleo
-- ---------------------------------------------------------------------
create or replace function public.document_link_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  execute format('select exists (select 1 from public.%I where id = $1 and household_id = $2)',
    case new.entity_type
      when 'bill' then 'bills' when 'bill_payment' then 'bill_payments'
      when 'appointment' then 'appointments'
      when 'task' then 'tasks' when 'chore_occurrence' then 'chore_occurrences'
    end)
  into ok using new.entity_id, new.household_id;
  if not ok then
    raise exception 'Elemento collegato non trovato in questo nucleo' using errcode = '23503';
  end if;
  return new;
end $$;
create trigger document_links_validate before insert or update on public.document_links
  for each row execute function public.document_link_validate();

-- ---------------------------------------------------------------------
-- Notifiche: inserimento rispettando le preferenze dell'utente
-- ---------------------------------------------------------------------
create or replace function public.notify(
  p_household_id uuid, p_user_id uuid, p_type text, p_title text, p_body text,
  p_entity_type text, p_entity_id uuid, p_dedupe_key text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  pref jsonb;
begin
  if p_user_id is null then return; end if;
  -- non notificare a chi ha appena fatto l'azione
  if auth.uid() is not null and p_user_id = auth.uid() and p_dedupe_key is null then return; end if;
  select notification_prefs -> p_type into pref
  from public.user_preferences where user_id = p_user_id and household_id = p_household_id;
  if pref is not null and coalesce((pref ->> 'in_app')::boolean, true) = false
     and coalesce((pref ->> 'push')::boolean, false) = false
     and coalesce((pref ->> 'email')::boolean, false) = false then
    return;
  end if;
  insert into public.notifications (household_id, user_id, type, title, body, entity_type, entity_id, dedupe_key)
  values (p_household_id, p_user_id, p_type, p_title, p_body, p_entity_type, p_entity_id, p_dedupe_key)
  on conflict (user_id, dedupe_key) do nothing;
end $$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Storico attività + notifiche evento (un solo trigger per tabella)
-- ---------------------------------------------------------------------
create or replace function public.log_activity(
  p_household_id uuid, p_action text, p_entity_type text, p_entity_id uuid, p_summary text
) returns void
language sql security definer set search_path = public as $$
  insert into public.activity_log (household_id, actor_id, action, entity_type, entity_id, summary)
  values (p_household_id, auth.uid(), p_action, p_entity_type, p_entity_id, left(p_summary, 300))
$$;

create or replace function public.track_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
  hid uuid;
  label text;
  m record;
  ch_name text;
begin
  r := coalesce(new, old);
  hid := r.household_id;

  case tg_table_name
  when 'chore_occurrences' then
    select name into ch_name from public.chores where id = r.chore_id;
    if tg_op = 'UPDATE' and new.status = 'done' and old.status <> 'done' then
      perform public.log_activity(hid, 'completed', 'chore_occurrence', r.id, 'ha completato «' || ch_name || '»');
    elsif tg_op = 'UPDATE' and new.status = 'skipped' and old.status <> 'skipped' then
      perform public.log_activity(hid, 'skipped', 'chore_occurrence', r.id, 'ha saltato «' || ch_name || '»');
    end if;
    if (tg_op = 'INSERT' and new.assignee_id is not null and new.scheduled_at < now() + interval '2 days')
       or (tg_op = 'UPDATE' and new.assignee_id is distinct from old.assignee_id) then
      perform public.notify(hid, new.assignee_id, 'chore_assigned', 'Nuovo turno: ' || ch_name,
        to_char(new.scheduled_at at time zone (select timezone from public.households where id = hid), 'DD/MM HH24:MI'),
        'chore_occurrence', new.id);
    end if;

  when 'chores' then
    if tg_op = 'INSERT' then
      perform public.log_activity(hid, 'created', 'chore', r.id, 'ha creato il turno «' || r.name || '»');
    end if;

  when 'bills' then
    if tg_op = 'INSERT' and not new.is_estimate then
      perform public.log_activity(hid, 'created', 'bill', r.id, 'ha registrato la bolletta ' || r.provider);
      for m in select user_id from public.household_members where household_id = hid and user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000') loop
        perform public.notify(hid, m.user_id, 'bill_created', 'Nuova bolletta: ' || r.provider,
          to_char(new.amount, 'FM999G990D00') || ' € · scade il ' || to_char(new.due_date, 'DD/MM/YYYY'), 'bill', new.id);
      end loop;
    end if;

  when 'bill_payments' then
    if tg_op = 'INSERT' then
      select provider into label from public.bills where id = r.bill_id;
      perform public.log_activity(hid, 'paid', 'bill', r.bill_id, 'ha confermato il pagamento di ' || label);
    end if;

  when 'appointments' then
    if tg_op = 'INSERT' then
      perform public.log_activity(hid, 'created', 'appointment', r.id, 'ha aggiunto l''appuntamento «' || r.title || '»');
      for m in select user_id from public.household_members where household_id = hid and user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000') loop
        perform public.notify(hid, m.user_id, 'appointment_created', 'Nuovo appuntamento: ' || r.title,
          to_char(new.starts_at at time zone (select timezone from public.households where id = hid), 'DD/MM HH24:MI'),
          'appointment', new.id);
      end loop;
    elsif new.status is distinct from old.status then
      perform public.log_activity(hid, 'updated', 'appointment', r.id, 'ha aggiornato «' || r.title || '»');
    end if;

  when 'tasks' then
    if tg_op = 'INSERT' and new.previous_task_id is null then
      perform public.log_activity(hid, 'created', 'task', r.id, 'ha creato l''attività «' || r.title || '»');
    elsif tg_op = 'UPDATE' and new.status = 'done' and old.status <> 'done' then
      perform public.log_activity(hid, 'completed', 'task', r.id, 'ha completato «' || r.title || '»');
    end if;
    if (tg_op = 'INSERT' and new.assignee_id is not null)
       or (tg_op = 'UPDATE' and new.assignee_id is distinct from old.assignee_id) then
      perform public.notify(hid, new.assignee_id, 'task_assigned', 'Nuova attività: ' || new.title, null, 'task', new.id);
    end if;

  when 'shopping_items' then
    if tg_op = 'INSERT' then
      perform public.log_activity(hid, 'created', 'shopping_item', r.id, 'ha aggiunto ' || r.name || ' alla spesa');
      for m in select user_id from public.household_members where household_id = hid and user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000') loop
        perform public.notify(hid, m.user_id, 'shopping_item_added', 'Aggiunto alla spesa: ' || r.name, null,
          'shopping_list', r.list_id, 'shop:' || r.list_id || ':' || to_char(now(), 'YYYYMMDDHH24'));
      end loop;
    end if;

  when 'documents' then
    if tg_op = 'INSERT' then
      perform public.log_activity(hid, 'created', 'document', r.id, 'ha caricato il documento «' || r.title || '»');
    end if;


  when 'household_members' then
    if tg_op = 'INSERT' then
      select trim(first_name || ' ' || last_name) into label from public.profiles where id = r.user_id;
      perform public.log_activity(hid, 'joined', 'member', r.user_id, coalesce(nullif(label, ''), 'Un nuovo membro') || ' è entrato nel nucleo');
      for m in select user_id from public.household_members where household_id = hid and user_id <> r.user_id loop
        perform public.notify(hid, m.user_id, 'member_joined', coalesce(nullif(label, ''), 'Un nuovo membro') || ' si è unito', null, 'member', r.user_id);
      end loop;
    end if;
  else
    null;
  end case;

  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['chore_occurrences','chores','bills','bill_payments','appointments','tasks',
                           'shopping_items','documents','household_members'] loop
    execute format('create trigger %I after insert or update on public.%I for each row execute function public.track_changes()',
                   t || '_track', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Agenda unificata: una riga per ogni impegno nell'intervallo richiesto
-- ---------------------------------------------------------------------
create or replace function public.get_agenda(p_household_id uuid, p_from date, p_to date)
returns table (
  kind text, item_id uuid, title text, starts_at timestamptz, ends_at timestamptz,
  all_day boolean, status text, person_id uuid, category_id uuid, meta jsonb
)
language plpgsql stable security definer set search_path = public as $$
declare tz text;
begin
  if not public.is_member(p_household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 400 then
    raise exception 'Intervallo non valido' using errcode = '22023';
  end if;
  select timezone into tz from public.households where id = p_household_id;

  return query
  -- turni
  select 'chore', o.id, c.name, o.scheduled_at,
         o.scheduled_at + make_interval(mins => coalesce(c.duration_minutes, 0)),
         false, o.status::text, o.assignee_id, c.category_id,
         jsonb_build_object('chore_id', c.id, 'icon', c.icon, 'priority', c.priority, 'points', c.points)
  from public.chore_occurrences o join public.chores c on c.id = o.chore_id
  where o.household_id = p_household_id
    and (o.scheduled_at at time zone tz)::date between p_from and p_to
  union all
  -- appuntamenti
  select 'appointment', a.id, a.title, a.starts_at, a.ends_at, a.all_day, a.status::text,
         coalesce(a.attendee_id, a.responsible_id), a.category_id,
         jsonb_build_object('contact', a.contact_name, 'company', a.contact_company, 'phone', a.contact_phone, 'address', a.address)
  from public.appointments a
  where a.household_id = p_household_id
    and (a.starts_at at time zone tz)::date between p_from and p_to
  union all
  -- attività con scadenza
  select 'task', t.id, t.title, t.due_at, null::timestamptz, false, t.status::text, t.assignee_id, t.category_id,
         jsonb_build_object('priority', t.priority)
  from public.tasks t
  where t.household_id = p_household_id and t.due_at is not null and t.status <> 'cancelled'
    and (t.due_at at time zone tz)::date between p_from and p_to
  union all
  -- scadenze bollette
  select 'bill', b.id, b.provider, (b.due_date + time '09:00') at time zone tz, null::timestamptz, true,
         b.status, b.responsible_id, b.category_id,
         jsonb_build_object('amount', b.amount, 'paid_amount', b.paid_amount, 'is_estimate', b.is_estimate)
  from public.bills_with_status b
  where b.household_id = p_household_id and b.due_date between p_from and p_to
  union all
  -- documenti in scadenza
  select 'document', d.id, d.title, (d.expires_on + time '09:00') at time zone tz, null::timestamptz, true,
         case when d.expires_on < public.household_today(p_household_id) then 'expired' else 'expiring' end,
         d.uploaded_by, d.category_id, jsonb_build_object('mime_type', d.mime_type)
  from public.documents d
  where d.household_id = p_household_id and d.expires_on between p_from and p_to
  union all
  -- raccolta differenziata (calcolata dalle regole, con eccezioni)
  select 'waste', ws.id, wt.name, (coalesce(we.new_date, d) + ws.expose_from) at time zone tz,
         case when ws.expose_until is null then null else (coalesce(we.new_date, d) + ws.expose_until) at time zone tz end,
         false, 'scheduled', ws.responsible_id, null::uuid,
         jsonb_build_object('waste_type_id', wt.id, 'color', wt.color, 'icon', wt.icon,
                            'original_date', d, 'moved', we.new_date is not null)
  from public.waste_schedules ws
  join public.waste_types wt on wt.id = ws.waste_type_id
  cross join lateral public.recurrence_dates(ws.recurrence, ws.starts_on, p_from - 7, p_to + 7) d
  left join public.waste_exceptions we on we.schedule_id = ws.id and we.original_date = d
  where ws.household_id = p_household_id and ws.is_active
    and not (we.id is not null and we.new_date is null)
    and coalesce(we.new_date, d) between p_from and p_to
  order by 4;
end $$;

-- ---------------------------------------------------------------------
-- Riepilogo per la dashboard
-- ---------------------------------------------------------------------
create or replace function public.get_dashboard_summary(p_household_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz text;
  today date;
  res jsonb;
begin
  if not public.is_member(p_household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  select timezone into tz from public.households where id = p_household_id;
  today := public.household_today(p_household_id);

  select jsonb_build_object(
    'chores_today_open', (select count(*) from public.chore_occurrences o
        where o.household_id = p_household_id and (o.scheduled_at at time zone tz)::date = today
          and o.status in ('todo', 'in_progress', 'reassigned')),
    'chores_today_done', (select count(*) from public.chore_occurrences o
        where o.household_id = p_household_id and (o.scheduled_at at time zone tz)::date = today and o.status = 'done'),
    'chores_week_done', (select count(*) from public.chore_occurrences o
        where o.household_id = p_household_id and o.status = 'done'
          and (o.scheduled_at at time zone tz)::date between date_trunc('week', today)::date and today),
    'bills_unpaid', (select count(*) from public.bills_with_status b
        where b.household_id = p_household_id and b.status <> 'paid' and not b.is_estimate),
    'bills_unpaid_amount', (select coalesce(sum(b.amount - b.paid_amount), 0) from public.bills_with_status b
        where b.household_id = p_household_id and b.status <> 'paid' and not b.is_estimate),
    'bills_overdue', (select count(*) from public.bills_with_status b
        where b.household_id = p_household_id and b.status = 'overdue'),
    'deadlines_7d', (select count(*) from public.bills_with_status b
        where b.household_id = p_household_id and b.status <> 'paid' and b.due_date between today and today + 7)
      + (select count(*) from public.tasks t where t.household_id = p_household_id
          and t.status in ('todo', 'in_progress') and (t.due_at at time zone tz)::date between today and today + 7)
      + (select count(*) from public.documents d where d.household_id = p_household_id
          and d.expires_on between today and today + 7),
    'appointments_upcoming', (select count(*) from public.appointments a
        where a.household_id = p_household_id and a.status not in ('completed', 'cancelled')
          and a.starts_at between now() and now() + interval '7 days'),
    'appointments_to_confirm', (select count(*) from public.appointments a
        where a.household_id = p_household_id and a.status = 'to_confirm' and a.starts_at >= now()),
    'shopping_items_open', (select count(*) from public.shopping_items si
        join public.shopping_lists sl on sl.id = si.list_id
        where si.household_id = p_household_id and not si.is_checked and not sl.is_archived),
    'tasks_overdue', (select count(*) from public.tasks t where t.household_id = p_household_id
        and t.status in ('todo', 'in_progress') and t.due_at < now()),
    'chores_missed_7d', (select count(*) from public.chore_occurrences o
        where o.household_id = p_household_id and o.status in ('todo', 'reassigned')
          and o.scheduled_at between now() - interval '7 days' and now() - interval '6 hours'),
    'documents_expiring_30d', (select count(*) from public.documents d
        where d.household_id = p_household_id and d.expires_on between today and today + 30),
    'shopping_lists_active', (select count(*) from public.shopping_lists sl
        where sl.household_id = p_household_id and not sl.is_archived)
  ) into res;
  return res;
end $$;

-- ---------------------------------------------------------------------
-- Ricerca globale (accenti ignorati, corrispondenza parziale)
-- ---------------------------------------------------------------------
create or replace function public.global_search(p_household_id uuid, p_query text, p_limit int default 8)
returns table (kind text, item_id uuid, title text, subtitle text, occurred_at timestamptz)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  q text := public.search_norm(btrim(p_query));
  pat text;
  lim int := least(greatest(p_limit, 1), 25);
begin
  if not public.is_member(p_household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  if char_length(q) < 2 then return; end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  (select 'task', t.id, t.title, t.status::text, t.due_at from public.tasks t
   where t.household_id = p_household_id and public.search_norm(t.title || ' ' || coalesce(t.description, '')) like pat
   order by t.due_at desc nulls last limit lim)
  union all
  (select 'chore', c.id, c.name, coalesce(c.description, ''), c.starts_at from public.chores c
   where c.household_id = p_household_id and public.search_norm(c.name || ' ' || coalesce(c.description, '')) like pat
   limit lim)
  union all
  (select 'bill', b.id, b.provider, to_char(b.amount, 'FM999G990D00') || ' €', b.due_date::timestamptz from public.bills b
   where b.household_id = p_household_id and public.search_norm(b.provider || ' ' || coalesce(b.notes, '')) like pat
   order by b.due_date desc limit lim)
  union all
  (select 'document', d.id, d.title, array_to_string(d.tags, ', '), d.created_at from public.documents d
   where d.household_id = p_household_id
     and (public.search_norm(d.title || ' ' || coalesce(d.description, '') || ' ' || public.arr_text(d.tags)) like pat
          or public.search_norm(coalesce(d.extracted_text, '')) like pat)
   order by d.created_at desc limit lim)
  union all
  (select 'appointment', a.id, a.title, coalesce(a.contact_company, a.contact_name, ''), a.starts_at from public.appointments a
   where a.household_id = p_household_id
     and public.search_norm(a.title || ' ' || coalesce(a.contact_name, '') || ' ' || coalesce(a.contact_company, '')) like pat
   order by a.starts_at desc limit lim)
  union all
  (select 'product', p.id, p.name, case when p.is_favorite then 'Preferito' else '' end, p.last_purchased_at
   from public.shopping_products p
   where p.household_id = p_household_id and public.search_norm(p.name) like pat
   order by p.purchase_count desc limit lim)
  union all
  (select 'waste', wt.id, wt.name, 'Raccolta differenziata', null::timestamptz from public.waste_types wt
   where wt.household_id = p_household_id and public.search_norm(wt.name) like pat
   limit lim);
end $$;

-- ---------------------------------------------------------------------
-- Statistiche
-- ---------------------------------------------------------------------
create or replace function public.get_member_chore_stats(p_household_id uuid, p_from date, p_to date)
returns table (user_id uuid, assigned bigint, done bigint, skipped bigint, missed bigint, points bigint)
language plpgsql stable security definer set search_path = public as $$
declare tz text;
begin
  if not public.is_member(p_household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  select timezone into tz from public.households where id = p_household_id;
  return query
  select m.user_id,
    count(o.id),
    count(o.id) filter (where o.status = 'done'),
    count(o.id) filter (where o.status = 'skipped'),
    count(o.id) filter (where o.status in ('todo', 'reassigned', 'in_progress') and o.scheduled_at < now()),
    coalesce(sum(o.points_awarded), 0)::bigint
  from public.household_members m
  left join public.chore_occurrences o
    on o.household_id = m.household_id
   and coalesce(o.completed_by, o.assignee_id) = m.user_id
   and (o.scheduled_at at time zone tz)::date between p_from and p_to
  where m.household_id = p_household_id
  group by m.user_id;
end $$;

-- Spese per mese e categoria: "registrate" (per scadenza) e "pagate" (per data pagamento).
create or replace function public.get_expense_stats(p_household_id uuid, p_from date, p_to date)
returns table (month date, category_id uuid, registered numeric, paid numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member(p_household_id) then
    raise exception 'Accesso negato' using errcode = '42501';
  end if;
  return query
  with reg as (
    select date_trunc('month', b.due_date)::date as m, b.category_id as cat, sum(b.amount) as amt
    from public.bills b
    where b.household_id = p_household_id and not b.is_estimate and b.due_date between p_from and p_to
    group by 1, 2
  ), pay as (
    select date_trunc('month', p.paid_on)::date as m, b.category_id as cat, sum(p.amount) as amt
    from public.bill_payments p join public.bills b on b.id = p.bill_id
    where p.household_id = p_household_id and p.paid_on between p_from and p_to
    group by 1, 2
  )
  select coalesce(reg.m, pay.m), coalesce(reg.cat, pay.cat), coalesce(reg.amt, 0), coalesce(pay.amt, 0)
  from reg full join pay on reg.m = pay.m and reg.cat is not distinct from pay.cat
  order by 1, 2;
end $$;

-- ---------------------------------------------------------------------
-- Job pianificati (chiamati da pg_cron, vedi migrazione 0005)
-- ---------------------------------------------------------------------
create or replace function public.job_generate_occurrences() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.chores where is_active and recurrence is not null loop
    perform public.generate_chore_occurrences(r.id);
  end loop;
  for r in select id from public.bill_series where is_active loop
    perform public.generate_bill_series(r.id);
  end loop;
end $$;

create or replace function public.job_generate_reminders() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  -- bollette in scadenza (chi è responsabile, altrimenti gli admin)
  for r in
    select b.id, b.household_id, b.provider, b.due_date, b.amount, b.responsible_id
    from public.bills_with_status b
    where b.status = 'due_soon' and not b.is_estimate
  loop
    perform public.notify(r.household_id, u.user_id, 'bill_due', 'Bolletta in scadenza: ' || r.provider,
      'Scade il ' || to_char(r.due_date, 'DD/MM/YYYY'), 'bill', r.id, 'bill_due:' || r.id)
    from (select r.responsible_id as user_id where r.responsible_id is not null
          union select user_id from public.household_members
          where household_id = r.household_id and role = 'admin' and r.responsible_id is null) u;
  end loop;

  -- appuntamenti imminenti, secondo gli anticipi impostati
  for r in
    select a.id, a.household_id, a.title, a.starts_at, a.attendee_id, a.responsible_id, mins
    from public.appointments a cross join unnest(a.remind_minutes_before) mins
    where a.status not in ('completed', 'cancelled')
      and a.starts_at - make_interval(mins => mins) <= now() and a.starts_at > now()
  loop
    perform public.notify(r.household_id, u.uid, 'appointment_upcoming', 'Promemoria: ' || r.title,
      to_char(r.starts_at at time zone (select timezone from public.households where id = r.household_id), 'DD/MM HH24:MI'),
      'appointment', r.id, 'appt:' || r.id || ':' || r.mins)
    from (select distinct x as uid from unnest(array[r.attendee_id, r.responsible_id]) x where x is not null) u;
  end loop;

  -- turni di oggi ancora da fare (1 ora prima) e turni mancati
  for r in
    select o.id, o.household_id, o.assignee_id, c.name, o.scheduled_at
    from public.chore_occurrences o join public.chores c on c.id = o.chore_id
    where o.status in ('todo', 'reassigned') and o.assignee_id is not null
      and o.scheduled_at between now() and now() + interval '1 hour'
  loop
    perform public.notify(r.household_id, r.assignee_id, 'chore_due', 'Tra poco: ' || r.name, null,
      'chore_occurrence', r.id, 'chore_due:' || r.id);
  end loop;
  for r in
    select o.id, o.household_id, o.assignee_id, c.name
    from public.chore_occurrences o join public.chores c on c.id = o.chore_id
    where o.status in ('todo', 'reassigned') and o.assignee_id is not null
      and o.scheduled_at between now() - interval '2 days' and now() - interval '6 hours'
  loop
    perform public.notify(r.household_id, r.assignee_id, 'chore_missed', 'Turno non completato: ' || r.name, null,
      'chore_occurrence', r.id, 'chore_missed:' || r.id);
  end loop;

  -- attività in scadenza
  for r in
    select t.id, t.household_id, t.assignee_id, t.title, t.created_by
    from public.tasks t
    where t.status in ('todo', 'in_progress') and t.due_at is not null
      and t.due_at - make_interval(mins => coalesce(t.remind_minutes_before, 1440)) <= now()
      and t.due_at > now() - interval '1 day'
  loop
    perform public.notify(r.household_id, coalesce(r.assignee_id, r.created_by), 'task_due', 'In scadenza: ' || r.title, null,
      'task', r.id, 'task_due:' || r.id);
  end loop;

  -- documenti in scadenza (a chi li ha caricati e agli admin)
  for r in
    select d.id, d.household_id, d.title, d.expires_on, d.uploaded_by
    from public.documents d
    where d.expires_on is not null
      and d.expires_on - d.remind_days_before <= public.household_today(d.household_id)
      and d.expires_on >= public.household_today(d.household_id) - 30
  loop
    perform public.notify(r.household_id, u.user_id, 'document_expiring', 'Documento in scadenza: ' || r.title,
      'Scade il ' || to_char(r.expires_on, 'DD/MM/YYYY'), 'document', r.id,
      'doc:' || r.id || ':' || r.expires_on)
    from (select r.uploaded_by as user_id where r.uploaded_by is not null
          union select user_id from public.household_members
          where household_id = r.household_id and role = 'admin') u;
  end loop;

  -- raccolta differenziata: all'orario di esposizione di oggi
  for r in
    select ag.household_id, ag.title, ag.starts_at, ag.item_id, ag.person_id
    from public.households h
    cross join lateral (
      select h.id as household_id, ws.id as item_id, wt.name as title, ws.responsible_id as person_id,
             (coalesce(we.new_date, d) + ws.expose_from) at time zone h.timezone as starts_at
      from public.waste_schedules ws
      join public.waste_types wt on wt.id = ws.waste_type_id
      cross join lateral public.recurrence_dates(ws.recurrence, ws.starts_on,
          public.household_today(h.id) - 7, public.household_today(h.id) + 1) d
      left join public.waste_exceptions we on we.schedule_id = ws.id and we.original_date = d
      where ws.household_id = h.id and ws.is_active and not (we.id is not null and we.new_date is null)
    ) ag
    where ag.starts_at between now() - interval '15 minutes' and now() + interval '30 minutes'
  loop
    perform public.notify(r.household_id, u.user_id, 'waste_reminder', 'Raccolta: ' || r.title,
      'Da esporre entro le ' || to_char(r.starts_at at time zone (select timezone from public.households where id = r.household_id), 'HH24:MI'),
      'waste_schedule', r.item_id, 'waste:' || r.item_id || ':' || to_char(r.starts_at, 'YYYYMMDD'))
    from (select r.person_id as user_id where r.person_id is not null
          union select user_id from public.household_members where household_id = r.household_id and r.person_id is null) u;
  end loop;
end $$;
