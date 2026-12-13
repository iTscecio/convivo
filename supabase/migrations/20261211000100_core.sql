-- =====================================================================
-- Convivo · 0001 · Nucleo: estensioni, tipi, profili, nuclei familiari,
-- membri, inviti, categorie, preferenze, funzioni di permesso.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- Tipi enumerati
-- ---------------------------------------------------------------------
create type public.household_role as enum ('admin', 'member');
create type public.priority_level as enum ('low', 'medium', 'high', 'urgent');
create type public.chore_status as enum ('todo', 'in_progress', 'done', 'skipped', 'reassigned');
create type public.rotation_mode as enum ('none', 'round_robin', 'balanced');
create type public.appointment_status as enum ('scheduled', 'to_confirm', 'confirmed', 'in_progress', 'completed', 'cancelled');
create type public.task_status as enum ('todo', 'in_progress', 'done', 'cancelled');
create type public.ocr_status as enum ('none', 'pending', 'done', 'failed');
create type public.category_module as enum (
  'chore', 'bill', 'appointment', 'shopping', 'task', 'document'
);

-- ---------------------------------------------------------------------
-- Utilità generiche
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Impedisce di spostare una riga da un nucleo a un altro.
create or replace function public.prevent_household_change() returns trigger
language plpgsql as $$
begin
  if new.household_id is distinct from old.household_id then
    raise exception 'household_id non modificabile' using errcode = '42501';
  end if;
  return new;
end $$;

-- unaccent immutabile per indici e ricerca.
create or replace function public.f_unaccent(text) returns text
language sql immutable parallel safe strict
set search_path = extensions, public
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

create or replace function public.search_norm(text) returns text
language sql immutable parallel safe
as $$ select lower(public.f_unaccent(coalesce($1, ''))) $$;

create or replace function public.arr_text(text[]) returns text
language sql immutable parallel safe
as $$ select coalesce(array_to_string($1, ' '), '') $$;

-- ---------------------------------------------------------------------
-- Profili utente (1:1 con auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 80),
  last_name text not null default '' check (char_length(last_name) <= 80),
  email text,
  avatar_path text,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  locale text not null default 'it-IT',
  last_household_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Crea il profilo alla registrazione.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, first_name, last_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'first_name', ''),
    coalesce(new.raw_user_meta_data ->> 'last_name', '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Nuclei familiari e membri
-- ---------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  timezone text not null default 'Europe/Rome',
  currency char(3) not null default 'EUR',
  -- impostazioni del nucleo: punti, giorni di preavviso bollette, ecc.
  settings jsonb not null default jsonb_build_object(
    'gamification_enabled', false,
    'bill_due_soon_days', 7,
    'occurrence_horizon_days', 60
  ),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger households_updated_at before update on public.households
  for each row execute function public.set_updated_at();

alter table public.profiles
  add constraint profiles_last_household_fk
  foreign key (last_household_id) references public.households(id) on delete set null;

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.household_role not null default 'member',
  color text not null default '#7C8DB5' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members(user_id);

-- ---------------------------------------------------------------------
-- Funzioni di permesso (usate dalle policy RLS).
-- SECURITY DEFINER per evitare ricorsione nelle policy di household_members.
-- ---------------------------------------------------------------------
create or replace function public.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.household_members
    where household_id = hid and user_id = auth.uid()
  )
$$;

create or replace function public.is_admin(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.household_members
    where household_id = hid and user_id = auth.uid() and role = 'admin'
  )
$$;

-- Punto unico per i permessi: oggi mappa i due ruoli, domani potrà leggere
-- una tabella di ruoli personalizzati senza toccare le policy.
create or replace function public.has_permission(hid uuid, perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when perm in ('household.manage', 'members.manage', 'invites.manage', 'data.delete_any', 'settings.manage')
      then public.is_admin(hid)
    else public.is_member(hid)
  end
$$;

-- Può cancellare: admin, oppure chi ha creato la riga.
create or replace function public.can_delete(hid uuid, creator uuid) returns boolean
language sql stable as $$
  select public.has_permission(hid, 'data.delete_any') or (creator is not null and creator = auth.uid() and public.is_member(hid))
$$;

-- Due utenti condividono almeno un nucleo?
create or replace function public.shares_household(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.household_members a
    join public.household_members b on a.household_id = b.household_id
    where a.user_id = auth.uid() and b.user_id = other
  )
$$;

-- Non lasciare mai un nucleo senza amministratori.
create or replace function public.guard_last_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  hid uuid := coalesce(old.household_id, new.household_id);
begin
  -- se il nucleo stesso è in cancellazione, non bloccare
  if not exists (select 1 from public.households where id = hid) then
    return coalesce(new, old);
  end if;
  if (tg_op = 'DELETE' and old.role = 'admin')
     or (tg_op = 'UPDATE' and old.role = 'admin' and new.role <> 'admin') then
    if not exists (
      select 1 from public.household_members
      where household_id = hid and role = 'admin' and user_id <> old.user_id
    ) then
      raise exception 'Il nucleo deve avere almeno un amministratore' using errcode = 'P0001';
    end if;
  end if;
  return coalesce(new, old);
end $$;

create trigger household_members_guard_admin
  before update or delete on public.household_members
  for each row execute function public.guard_last_admin();

-- ---------------------------------------------------------------------
-- Inviti (si salva solo l'hash del token)
-- ---------------------------------------------------------------------
create table public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.household_role not null default 'member',
  token_hash text not null unique,
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index household_invites_household_idx on public.household_invites(household_id);

-- ---------------------------------------------------------------------
-- Categorie (una tabella per tutti i moduli, personalizzabili per nucleo)
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  module public.category_module not null,
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default 'tag',
  color text not null default '#94A3B8' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order int not null default 0,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  unique (household_id, module, name)
);
create trigger categories_no_move before update on public.categories
  for each row execute function public.prevent_household_change();

-- ---------------------------------------------------------------------
-- Preferenze per utente e per nucleo (dashboard, notifiche)
-- ---------------------------------------------------------------------
create table public.user_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  dashboard_layout jsonb not null default '[
    {"id":"welcome","visible":true},{"id":"summary","visible":true},
    {"id":"today","visible":true},{"id":"upcoming","visible":true},
    {"id":"attention","visible":true},{"id":"activity","visible":true}
  ]'::jsonb,
  -- { "<tipo notifica>": {"in_app":true,"push":false,"email":false} }
  notification_prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, household_id)
);
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Categorie predefinite per un nuovo nucleo
-- ---------------------------------------------------------------------
create or replace function public.seed_household_defaults(hid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.categories (household_id, module, name, icon, color, sort_order, is_system)
  select hid, m::public.category_module, n, i, c, s, true
  from (values
    ('chore','Cucina','cooking-pot','#F59E0B',1),
    ('chore','Pulizie','sparkles','#38BDF8',2),
    ('chore','Bucato','shirt','#A78BFA',3),
    ('chore','Rifiuti','trash-2','#22C55E',4),
    ('chore','Riordino','layout-grid','#F472B6',5),
    ('chore','Altro','circle-dot','#94A3B8',99),

    ('bill','Energia elettrica','zap','#F59E0B',1),
    ('bill','Gas','flame','#F97316',2),
    ('bill','Acqua','droplet','#0EA5E9',3),
    ('bill','Internet','wifi','#6366F1',4),
    ('bill','Telefonia','smartphone','#8B5CF6',5),
    ('bill','Condominio','building-2','#64748B',6),
    ('bill','Affitto o mutuo','house','#0F766E',7),
    ('bill','Assicurazioni','shield-check','#14B8A6',8),
    ('bill','Abbonamenti','repeat','#EC4899',9),
    ('bill','Manutenzioni','wrench','#A16207',10),
    ('bill','Spese straordinarie','sparkle','#DC2626',11),
    ('bill','Altre spese','receipt','#94A3B8',99),

    ('appointment','Tecnico','wrench','#0EA5E9',1),
    ('appointment','Consegna','package','#F59E0B',2),
    ('appointment','Condominio','building-2','#64748B',3),
    ('appointment','Ritiro ingombranti','truck','#22C55E',4),
    ('appointment','Altro','calendar','#94A3B8',99),

    ('shopping','Frutta e verdura','apple','#22C55E',1),
    ('shopping','Carne e pesce','fish','#EF4444',2),
    ('shopping','Latticini','milk','#FDE68A',3),
    ('shopping','Dispensa','wheat','#D97706',4),
    ('shopping','Surgelati','snowflake','#38BDF8',5),
    ('shopping','Bevande','cup-soda','#6366F1',6),
    ('shopping','Prodotti per la pulizia','spray-can','#14B8A6',7),
    ('shopping','Igiene personale','bath','#EC4899',8),
    ('shopping','Altro','shopping-basket','#94A3B8',99),

    ('task','Telefonate','phone','#0EA5E9',1),
    ('task','Prenotazioni','calendar-check','#8B5CF6',2),
    ('task','Documenti','file-text','#64748B',3),
    ('task','Acquisti','shopping-bag','#F59E0B',4),
    ('task','Altro','check-square','#94A3B8',99),


    ('document','Bollette','receipt','#F59E0B',1),
    ('document','Contratti','file-signature','#6366F1',2),
    ('document','Assicurazioni','shield-check','#14B8A6',3),
    ('document','Garanzie','badge-check','#22C55E',4),
    ('document','Fatture','file-text','#0EA5E9',5),
    ('document','Manuali','book-open','#8B5CF6',6),
    ('document','Documenti condominiali','building-2','#64748B',7),
    ('document','Documenti personali','id-card','#EC4899',8),
    ('document','Altro','folder','#94A3B8',99)
  ) as d(m, n, i, c, s)
  on conflict do nothing;
end $$;

-- ---------------------------------------------------------------------
-- RPC: creazione nucleo (chi lo crea diventa amministratore)
-- ---------------------------------------------------------------------
create or replace function public.create_household(p_name text, p_timezone text default 'Europe/Rome')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  hid uuid;
begin
  if uid is null then
    raise exception 'Autenticazione richiesta' using errcode = '42501';
  end if;
  if p_timezone is null or not exists (select 1 from pg_timezone_names where name = p_timezone) then
    raise exception 'Fuso orario non valido' using errcode = '22023';
  end if;

  insert into public.households (name, timezone, created_by)
  values (btrim(p_name), p_timezone, uid)
  returning id into hid;

  insert into public.household_members (household_id, user_id, role)
  values (hid, uid, 'admin');

  insert into public.user_preferences (user_id, household_id) values (uid, hid)
  on conflict do nothing;

  perform public.seed_household_defaults(hid);

  update public.profiles set last_household_id = hid where id = uid;
  return hid;
end $$;

-- ---------------------------------------------------------------------
-- RPC: inviti
-- ---------------------------------------------------------------------
-- Restituisce il token in chiaro UNA sola volta; nel database resta l'hash.
create or replace function public.create_invite(
  p_household_id uuid,
  p_email text default null,
  p_role public.household_role default 'member',
  p_valid_days int default 7
) returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
declare
  raw text := encode(extensions.gen_random_bytes(24), 'hex');
  iid uuid;
  exp timestamptz := now() + make_interval(days => greatest(1, least(p_valid_days, 30)));
begin
  if not public.has_permission(p_household_id, 'invites.manage') then
    raise exception 'Solo un amministratore può invitare' using errcode = '42501';
  end if;
  insert into public.household_invites (household_id, email, role, token_hash, invited_by, expires_at)
  values (p_household_id, nullif(lower(btrim(p_email)), ''), p_role,
          encode(extensions.digest(raw, 'sha256'), 'hex'), auth.uid(), exp)
  returning id into iid;
  return query select iid, raw, exp;
end $$;

-- Anteprima dell'invito per la pagina di accettazione (nome nucleo, validità).
create or replace function public.get_invite_preview(p_token text)
returns table (household_name text, role public.household_role, expires_at timestamptz, is_valid boolean)
language sql stable security definer set search_path = public, extensions as $$
  select h.name, i.role, i.expires_at,
         (i.accepted_at is null and i.revoked_at is null and i.expires_at > now())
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

  if not found or inv.revoked_at is not null or inv.accepted_at is not null or inv.expires_at <= now() then
    raise exception 'Invito non valido o scaduto' using errcode = 'P0001';
  end if;

  -- se l'invito è nominativo, l'email deve coincidere
  if inv.email is not null then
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

  update public.household_invites
  set accepted_at = now(), accepted_by = uid
  where id = inv.id;

  update public.profiles set last_household_id = inv.household_id where id = uid;
  return inv.household_id;
end $$;
