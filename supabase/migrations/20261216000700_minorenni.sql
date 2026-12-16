-- =====================================================================
-- Convivo · 0007 · Minorenni (versione 0.1.3)
-- Un membro segnato come minorenne non vede bollette, spese e documenti.
-- Il blocco è nel database (policy e funzioni), non solo nell'app.
-- Solo un amministratore segna o toglie il flag; un minorenne non può
-- essere amministratore. Si può rieseguire senza problemi.
-- =====================================================================

alter table public.household_members
  add column if not exists is_minor boolean not null default false;

do $$ begin
  alter table public.household_members
    add constraint household_members_minor_not_admin check (not (is_minor and role = 'admin'));
exception when duplicate_object then null; end $$;

-- Solo un amministratore cambia il flag (anche sul proprio profilo no).
create or replace function public.guard_minor_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_minor is distinct from old.is_minor
     and auth.uid() is not null and not public.is_admin(new.household_id) then
    raise exception 'Solo un amministratore può cambiare chi è minorenne' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists household_members_guard_minor on public.household_members;
create trigger household_members_guard_minor before update on public.household_members
  for each row execute function public.guard_minor_flag();

-- Può vedere bollette, spese e documenti: membro e non minorenne.
create or replace function public.can_see_money(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.household_members
    where household_id = hid and user_id = auth.uid() and not is_minor
  )
$$;
grant execute on function public.can_see_money(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Policy: bollette, serie, pagamenti, documenti, collegamenti, file
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  creator text;
begin
  for t, creator in
    select * from (values
      ('documents', 'uploaded_by'), ('bill_series', 'created_by'),
      ('bills', 'created_by'), ('bill_payments', 'confirmed_by')
    ) v(t, c)
  loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_see_money(household_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_see_money(household_id) and (%I is null or %I = auth.uid()))', t || '_insert', t, creator, creator);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_see_money(household_id)) with check (public.can_see_money(household_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_see_money(household_id) and public.can_delete(household_id, %I))', t || '_delete', t, creator);
  end loop;
end $$;

drop policy if exists document_links_all on public.document_links;
create policy document_links_all on public.document_links for all to authenticated
  using (public.can_see_money(household_id)) with check (public.can_see_money(household_id));

drop policy if exists household_files_select on storage.objects;
drop policy if exists household_files_insert on storage.objects;
drop policy if exists household_files_update on storage.objects;
drop policy if exists household_files_delete on storage.objects;
create policy household_files_select on storage.objects for select to authenticated
  using (bucket_id = 'household-files' and public.can_see_money(public.storage_household_id(name)));
create policy household_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'household-files' and public.can_see_money(public.storage_household_id(name)));
create policy household_files_update on storage.objects for update to authenticated
  using (bucket_id = 'household-files' and public.can_see_money(public.storage_household_id(name)))
  with check (bucket_id = 'household-files' and public.can_see_money(public.storage_household_id(name)));
create policy household_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'household-files' and public.can_see_money(public.storage_household_id(name))
         and (public.is_admin(public.storage_household_id(name)) or owner = auth.uid()));

-- ---------------------------------------------------------------------
-- Funzioni che leggono bollette o documenti: le versioni complete
-- diventano interne (*_full) e quelle pubbliche filtrano per i minorenni.
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_proc where proname = 'get_agenda_full' and pronamespace = 'public'::regnamespace) then
    alter function public.get_agenda(uuid, date, date) rename to get_agenda_full;
  end if;
  if not exists (select 1 from pg_proc where proname = 'global_search_full' and pronamespace = 'public'::regnamespace) then
    alter function public.global_search(uuid, text, int) rename to global_search_full;
  end if;
  if not exists (select 1 from pg_proc where proname = 'get_dashboard_summary_full' and pronamespace = 'public'::regnamespace) then
    alter function public.get_dashboard_summary(uuid) rename to get_dashboard_summary_full;
  end if;
end $$;
revoke execute on function public.get_agenda_full(uuid, date, date) from public, anon, authenticated;
revoke execute on function public.global_search_full(uuid, text, int) from public, anon, authenticated;
revoke execute on function public.get_dashboard_summary_full(uuid) from public, anon, authenticated;

create or replace function public.get_agenda(p_household_id uuid, p_from date, p_to date)
returns table (
  kind text, item_id uuid, title text, starts_at timestamptz, ends_at timestamptz,
  all_day boolean, status text, person_id uuid, category_id uuid, meta jsonb
)
language sql stable security definer set search_path = public as $$
  select * from public.get_agenda_full(p_household_id, p_from, p_to) a
  where public.can_see_money(p_household_id) or a.kind not in ('bill', 'document')
$$;

create or replace function public.global_search(p_household_id uuid, p_query text, p_limit int default 8)
returns table (kind text, item_id uuid, title text, subtitle text, occurred_at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from public.global_search_full(p_household_id, p_query, p_limit) s
  where public.can_see_money(p_household_id) or s.kind not in ('bill', 'document')
$$;

create or replace function public.get_dashboard_summary(p_household_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  res jsonb := public.get_dashboard_summary_full(p_household_id);
  tz text;
  today date;
begin
  if public.can_see_money(p_household_id) then return res; end if;
  select timezone into tz from public.households where id = p_household_id;
  today := public.household_today(p_household_id);
  return res
    || jsonb_build_object(
      'bills_unpaid', 0, 'bills_unpaid_amount', 0, 'bills_overdue', 0, 'documents_expiring_30d', 0,
      -- scadenze: solo le attività
      'deadlines_7d', (select count(*) from public.tasks t where t.household_id = p_household_id
          and t.status in ('todo', 'in_progress') and (t.due_at at time zone tz)::date between today and today + 7),
      'can_see_money', false);
end $$;

create or replace function public.get_expense_stats(p_household_id uuid, p_from date, p_to date)
returns table (month date, category_id uuid, registered numeric, paid numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_see_money(p_household_id) then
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

-- Notifiche: niente bollette, spese o documenti ai minorenni.
create or replace function public.notify(
  p_household_id uuid, p_user_id uuid, p_type text, p_title text, p_body text,
  p_entity_type text, p_entity_id uuid, p_dedupe_key text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  pref jsonb;
begin
  if p_user_id is null then return; end if;
  if auth.uid() is not null and p_user_id = auth.uid() and p_dedupe_key is null then return; end if;
  if (p_type like 'bill%' or p_type like 'document%' or p_entity_type in ('bill', 'bill_payment', 'document'))
     and exists (select 1 from public.household_members
                 where household_id = p_household_id and user_id = p_user_id and is_minor) then
    return;
  end if;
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
revoke execute on function public.notify(uuid, uuid, text, text, text, text, uuid, text) from public, anon, authenticated;

grant execute on function public.get_agenda(uuid, date, date) to authenticated;
grant execute on function public.global_search(uuid, text, int) to authenticated;
grant execute on function public.get_dashboard_summary(uuid) to authenticated;
grant execute on function public.get_expense_stats(uuid, date, date) to authenticated;
