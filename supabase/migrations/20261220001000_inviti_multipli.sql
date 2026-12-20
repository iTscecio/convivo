-- =====================================================================
-- Convivo · 0010 · Link di invito per più persone (correzione della 0.1.5)
-- Un link senza email vale per tutte le persone che lo aprono finché non
-- scade o non viene annullato; un invito con email resta per una persona.
-- Si può rieseguire senza problemi.
-- =====================================================================

alter table public.household_invites
  add column if not exists uses int not null default 0;

-- conteggio per i link già usati prima di questa versione
update public.household_invites set uses = 1 where accepted_at is not null and uses = 0;

create or replace function public.get_invite_preview(p_token text)
returns table (household_name text, role public.household_role, expires_at timestamptz, is_valid boolean)
language sql stable security definer set search_path = public, extensions as $$
  select h.name, i.role, i.expires_at,
         (i.revoked_at is null and i.expires_at > now() and (i.email is null or i.accepted_at is null))
  from public.household_invites i
  join public.households h on h.id = i.household_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and auth.uid() is not null
$$;

create or replace function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  inv public.household_invites;
  my_email text;
begin
  if uid is null then
    raise exception 'Autenticazione richiesta' using errcode = '42501';
  end if;

  select * into inv from public.household_invites
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  for update;

  if not found or inv.revoked_at is not null or inv.expires_at <= now() then
    raise exception 'Invito non valido o scaduto' using errcode = 'P0001';
  end if;

  -- già in casa: nessun cambiamento, si entra e basta
  if exists (select 1 from public.household_members where household_id = inv.household_id and user_id = uid) then
    update public.profiles set last_household_id = inv.household_id where id = uid;
    return inv.household_id;
  end if;

  -- invito con email: vale per quella persona, una volta sola
  if inv.email is not null then
    if inv.accepted_at is not null then
      raise exception 'Invito non valido o scaduto' using errcode = 'P0001';
    end if;
    select lower(email) into my_email from auth.users where id = uid;
    if my_email is distinct from inv.email then
      raise exception 'Questo invito è destinato a un altro indirizzo email' using errcode = '42501';
    end if;
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (inv.household_id, uid, inv.role)
  on conflict (household_id, user_id) do nothing;

  insert into public.user_preferences (user_id, household_id) values (uid, inv.household_id)
  on conflict do nothing;

  -- accepted_at/accepted_by: il primo (inviti con email) o l'ultimo che è entrato
  update public.household_invites
  set uses = uses + 1,
      accepted_at = case when email is not null then now() else accepted_at end,
      accepted_by = uid
  where id = inv.id;

  update public.profiles set last_household_id = inv.household_id where id = uid;
  return inv.household_id;
end $$;
