-- =====================================================================
-- Convivo · 0005 · Storage privato, Realtime, job pianificati
-- =====================================================================

-- ---------------------------------------------------------------------
-- Storage: un bucket privato; percorso = {household_id}/{uuid}/{file}
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('household-files', 'household-files', false, 26214400,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

-- Converte in modo sicuro il primo segmento del percorso in uuid.
create or replace function public.storage_household_id(object_name text) returns uuid
language plpgsql immutable as $$
begin
  return (storage.foldername(object_name))[1]::uuid;
exception when others then
  return null;
end $$;
grant execute on function public.storage_household_id(text) to authenticated;

create policy household_files_select on storage.objects for select to authenticated
  using (bucket_id = 'household-files' and public.is_member(public.storage_household_id(name)));
create policy household_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'household-files' and public.is_member(public.storage_household_id(name)));
create policy household_files_update on storage.objects for update to authenticated
  using (bucket_id = 'household-files' and public.is_member(public.storage_household_id(name)))
  with check (bucket_id = 'household-files' and public.is_member(public.storage_household_id(name)));
create policy household_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'household-files'
         and (public.is_admin(public.storage_household_id(name)) or owner = auth.uid()));

-- Avatar: bucket separato, percorso = {user_id}/avatar.ext
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.shares_household(public.storage_household_id(name))));
create policy avatars_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- Realtime: tabelle che aggiornano l'interfaccia degli altri membri.
-- Realtime applica le stesse policy RLS: ognuno riceve solo il suo nucleo.
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.shopping_items, public.shopping_lists,
  public.chore_occurrences, public.tasks, public.appointments,
  public.bills, public.bill_payments, public.notifications, public.activity_log;

-- ---------------------------------------------------------------------
-- pg_cron (solo se l'estensione è disponibile: su Supabase va abilitata
-- da Dashboard → Database → Extensions)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('convivo-generate-occurrences', '15 2 * * *', 'select public.job_generate_occurrences()');
    perform cron.schedule('convivo-reminders', '*/15 * * * *', 'select public.job_generate_reminders()');
  else
    raise notice 'pg_cron non disponibile: job non pianificati';
  end if;
end $$;
