-- =====================================================================
-- Convivo · 0004 · Row Level Security e permessi
-- Regola generale: si vede e si modifica solo ciò che appartiene a un
-- nucleo di cui si è membri; cancella l'admin oppure chi ha creato la riga.
-- =====================================================================

-- Le funzioni non devono essere eseguibili da utenti anonimi.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
-- funzioni interne: solo service_role / pg_cron
revoke execute on function public.job_generate_occurrences() from authenticated;
revoke execute on function public.job_generate_reminders() from authenticated;
revoke execute on function public.seed_household_defaults(uuid) from authenticated;
revoke execute on function public.notify(uuid, uuid, text, text, text, text, uuid, text) from authenticated;
revoke execute on function public.log_activity(uuid, text, text, uuid, text) from authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.bills_with_status to authenticated;
revoke all on all tables in schema public from anon;

-- Ruolo corrente dell'utente (evita ricorsione nelle policy dei membri).
create or replace function public.my_role(hid uuid) returns public.household_role
language sql stable security definer set search_path = public as $$
  select role from public.household_members where household_id = hid and user_id = auth.uid()
$$;
grant execute on function public.my_role(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Profili
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_household(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- insert solo dal trigger di registrazione; nessuna delete dal client

-- ---------------------------------------------------------------------
-- Nuclei
-- ---------------------------------------------------------------------
alter table public.households enable row level security;
create policy households_select on public.households for select to authenticated
  using (public.is_member(id));
create policy households_update on public.households for update to authenticated
  using (public.has_permission(id, 'household.manage'))
  with check (public.has_permission(id, 'household.manage'));
create policy households_delete on public.households for delete to authenticated
  using (public.has_permission(id, 'household.manage'));
-- insert solo tramite create_household()

-- ---------------------------------------------------------------------
-- Membri
-- ---------------------------------------------------------------------
alter table public.household_members enable row level security;
create policy members_select on public.household_members for select to authenticated
  using (public.is_member(household_id));
create policy members_update on public.household_members for update to authenticated
  using (public.has_permission(household_id, 'members.manage')
         or (user_id = auth.uid()))   -- ognuno può cambiare il proprio colore
  with check (public.has_permission(household_id, 'members.manage')
              or (user_id = auth.uid() and role = public.my_role(household_id)));
create policy members_delete on public.household_members for delete to authenticated
  using (public.has_permission(household_id, 'members.manage') or user_id = auth.uid());
-- insert solo tramite create_household() / accept_invite()

-- ---------------------------------------------------------------------
-- Inviti: solo amministratori
-- ---------------------------------------------------------------------
alter table public.household_invites enable row level security;
create policy invites_select on public.household_invites for select to authenticated
  using (public.has_permission(household_id, 'invites.manage'));
create policy invites_update on public.household_invites for update to authenticated
  using (public.has_permission(household_id, 'invites.manage'))
  with check (public.has_permission(household_id, 'invites.manage'));
create policy invites_delete on public.household_invites for delete to authenticated
  using (public.has_permission(household_id, 'invites.manage'));
-- il token non è mai leggibile (né in chiaro né come hash)
revoke select, insert on public.household_invites from authenticated;
grant select (id, household_id, email, role, invited_by, expires_at, accepted_at, accepted_by, revoked_at, created_at)
  on public.household_invites to authenticated;

-- ---------------------------------------------------------------------
-- Categorie: tutti i membri le usano e le creano; le modifica/cancella l'admin
-- ---------------------------------------------------------------------
alter table public.categories enable row level security;
create policy categories_select on public.categories for select to authenticated
  using (public.is_member(household_id));
create policy categories_insert on public.categories for insert to authenticated
  with check (public.is_member(household_id) and not is_system);
create policy categories_update on public.categories for update to authenticated
  using (public.has_permission(household_id, 'settings.manage'))
  with check (public.has_permission(household_id, 'settings.manage'));
create policy categories_delete on public.categories for delete to authenticated
  using (public.has_permission(household_id, 'settings.manage') and not is_system);

-- ---------------------------------------------------------------------
-- Preferenze personali
-- ---------------------------------------------------------------------
alter table public.user_preferences enable row level security;
create policy prefs_all on public.user_preferences for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_member(household_id));

-- ---------------------------------------------------------------------
-- Tabelle dei moduli con colonna "creatore": stessa policy per tutte
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  creator text;
begin
  for t, creator in
    select * from (values
      ('documents', 'uploaded_by'), ('chores', 'created_by'), ('bill_series', 'created_by'),
      ('bills', 'created_by'), ('bill_payments', 'confirmed_by'),
      ('appointments', 'created_by'), ('waste_schedules', 'created_by'),
      ('shopping_lists', 'created_by'), ('shopping_items', 'added_by'),
      ('shopping_templates', 'created_by'), ('tasks', 'created_by')
    ) v(t, c)
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member(household_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_member(household_id) and (%I is null or %I = auth.uid()))', t || '_insert', t, creator, creator);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_delete(household_id, %I))', t || '_delete', t, creator);
  end loop;
end $$;

-- Tabelle senza creatore: membri leggono/scrivono, cancella chiunque sia membro
-- (sono dettagli di un'entità già protetta) salvo dove indicato.
do $$
declare t text;
begin
  foreach t in array array[
    'chore_rotation_members', 'waste_types', 'waste_exceptions',
    'shopping_template_items', 'document_links'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id))', t || '_all', t);
  end loop;
end $$;

-- Occorrenze dei turni: create dal sistema; i membri aggiornano lo stato;
-- cancellare singole occorrenze è da amministratore.
alter table public.chore_occurrences enable row level security;
create policy chore_occ_select on public.chore_occurrences for select to authenticated
  using (public.is_member(household_id));
create policy chore_occ_insert on public.chore_occurrences for insert to authenticated
  with check (public.is_member(household_id));
create policy chore_occ_update on public.chore_occurrences for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy chore_occ_delete on public.chore_occurrences for delete to authenticated
  using (public.has_permission(household_id, 'data.delete_any'));

-- Prodotti del catalogo: dal trigger o dai membri; cancella l'admin.
alter table public.shopping_products enable row level security;
create policy products_select on public.shopping_products for select to authenticated
  using (public.is_member(household_id));
create policy products_insert on public.shopping_products for insert to authenticated
  with check (public.is_member(household_id));
create policy products_update on public.shopping_products for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy products_delete on public.shopping_products for delete to authenticated
  using (public.has_permission(household_id, 'data.delete_any'));

-- Storico acquisti: solo lettura per i membri (scritto dal trigger).
alter table public.shopping_purchases enable row level security;
create policy purchases_select on public.shopping_purchases for select to authenticated
  using (public.is_member(household_id));

-- Notifiche: solo le proprie.
alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid() and public.is_member(household_id));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- Storico attività: lettura per i membri, scritto solo dai trigger.
alter table public.activity_log enable row level security;
create policy activity_select on public.activity_log for select to authenticated
  using (public.is_member(household_id));

-- Sottoscrizioni push: solo le proprie.
alter table public.push_subscriptions enable row level security;
create policy push_all on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
