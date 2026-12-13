-- =====================================================================
-- Convivo · 0002 · Tabelle dei moduli
-- Ogni tabella ha household_id; le chiavi esterne verso categorie, membri
-- e altre entità sono composite (household_id, id) così è impossibile
-- collegare dati di nuclei diversi, anche per errore.
-- =====================================================================

-- Formato ricorrenza (jsonb), sottoinsieme 1:1 di RRULE RFC 5545:
-- { "freq": "daily|weekly|monthly|yearly", "interval": 1,
--   "by_weekday": [1..7] (ISO, 1 = lunedì; solo weekly),
--   "by_monthday": 1..31 (solo monthly; se il mese è più corto: ultimo giorno),
--   "until": "YYYY-MM-DD", "count": n }
create or replace function public.is_valid_recurrence(r jsonb) returns boolean
language sql immutable as $$
  select r is null or (
    jsonb_typeof(r) = 'object'
    and r ->> 'freq' in ('daily', 'weekly', 'monthly', 'yearly')
    and coalesce((r ->> 'interval')::int, 1) between 1 and 366
    and (r -> 'by_weekday' is null or (
          jsonb_typeof(r -> 'by_weekday') = 'array'
          and not exists (select 1 from jsonb_array_elements_text(r -> 'by_weekday') w
                          where w !~ '^[1-7]$')))
    and (r -> 'by_monthday' is null or (r ->> 'by_monthday') ~ '^([1-9]|[12][0-9]|3[01])$')
    and (r -> 'until' is null or (r ->> 'until') ~ '^\d{4}-\d{2}-\d{2}$')
    and (r -> 'count' is null or (r ->> 'count') ~ '^[1-9][0-9]{0,3}$')
  )
$$;

-- =====================================================================
-- DOCUMENTI (prima, perché altre tabelle vi fanno riferimento)
-- =====================================================================
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  category_id uuid,
  storage_path text not null unique,       -- {household_id}/{uuid}/{nome file}
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  tags text[] not null default '{}',
  document_date date,
  -- scadenza del documento (carta d'identità, assicurazione, garanzia, contratto)
  expires_on date,
  remind_days_before int not null default 30 check (remind_days_before between 0 and 365),
  -- predisposizione OCR / riconoscimento automatico
  ocr_status public.ocr_status not null default 'none',
  extracted_text text,
  extracted_data jsonb,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id),
  check (storage_path like household_id::text || '/%')
);
create index documents_household_idx on public.documents(household_id, created_at desc);
create index documents_expiry_idx on public.documents(household_id, expires_on) where expires_on is not null;
create index documents_search_idx on public.documents
  using gin (public.search_norm(title || ' ' || coalesce(description, '') || ' ' || public.arr_text(tags)) extensions.gin_trgm_ops);

-- =====================================================================
-- TURNI DOMESTICI
-- =====================================================================
create table public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  description text,
  icon text not null default 'sparkles',
  category_id uuid,
  priority public.priority_level not null default 'medium',
  duration_minutes int check (duration_minutes is null or duration_minutes between 1 and 1440),
  points int not null default 1 check (points between 0 and 100),
  notes text,
  -- prima occorrenza (data e ora) e regola; recurrence null = turno singolo
  starts_at timestamptz not null,
  recurrence jsonb check (public.is_valid_recurrence(recurrence)),
  rotation_mode public.rotation_mode not null default 'none',
  default_assignee_id uuid,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id),
  foreign key (household_id, default_assignee_id) references public.household_members(household_id, user_id) on delete set null (default_assignee_id)
);
create index chores_household_idx on public.chores(household_id) where is_active;

-- Persone che partecipano alla rotazione, in ordine.
create table public.chore_rotation_members (
  household_id uuid not null,
  chore_id uuid not null,
  user_id uuid not null,
  position int not null,
  primary key (chore_id, user_id),
  foreign key (household_id, chore_id) references public.chores(household_id, id) on delete cascade,
  foreign key (household_id, user_id) references public.household_members(household_id, user_id) on delete cascade
);

create table public.chore_occurrences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  chore_id uuid not null,
  scheduled_at timestamptz not null,
  assignee_id uuid,
  status public.chore_status not null default 'todo',
  reassigned_from uuid references auth.users(id) on delete set null,
  is_manual_assignment boolean not null default false,
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  completion_notes text,
  photo_document_id uuid,
  points_awarded int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  unique (chore_id, scheduled_at),
  foreign key (household_id, chore_id) references public.chores(household_id, id) on delete cascade,
  foreign key (household_id, assignee_id) references public.household_members(household_id, user_id) on delete set null (assignee_id),
  foreign key (household_id, photo_document_id) references public.documents(household_id, id) on delete set null (photo_document_id)
);
create index chore_occ_household_time_idx on public.chore_occurrences(household_id, scheduled_at);
create index chore_occ_assignee_idx on public.chore_occurrences(assignee_id, scheduled_at);

-- =====================================================================
-- BOLLETTE E SPESE
-- =====================================================================
create table public.bill_series (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  provider text not null check (char_length(provider) between 1 and 120),
  category_id uuid,
  expected_amount numeric(12,2) check (expected_amount is null or expected_amount >= 0),
  first_due_date date not null,
  recurrence jsonb not null check (public.is_valid_recurrence(recurrence)),
  responsible_id uuid,
  payment_method text,
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id),
  foreign key (household_id, responsible_id) references public.household_members(household_id, user_id) on delete set null (responsible_id)
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  series_id uuid,
  provider text not null check (char_length(provider) between 1 and 120),
  category_id uuid,
  amount numeric(12,2) not null check (amount >= 0),
  is_estimate boolean not null default false,   -- generata da serie, importo da confermare
  issue_date date,
  due_date date not null,
  period_start date,
  period_end date,
  responsible_id uuid,
  payment_method text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  unique (series_id, due_date),
  check (period_end is null or period_start is null or period_end >= period_start),
  foreign key (household_id, series_id) references public.bill_series(household_id, id) on delete set null (series_id),
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id),
  foreign key (household_id, responsible_id) references public.household_members(household_id, user_id) on delete set null (responsible_id)
);
create index bills_household_due_idx on public.bills(household_id, due_date);
create index bills_search_idx on public.bills using gin (public.search_norm(provider || ' ' || coalesce(notes, '')) extensions.gin_trgm_ops);

-- Pagamento confermato manualmente: è l'unica cosa che rende "pagata" una bolletta.
create table public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  bill_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null default current_date,
  payment_method text,
  notes text,
  confirmed_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, bill_id) references public.bills(household_id, id) on delete cascade
);
create index bill_payments_bill_idx on public.bill_payments(bill_id);

-- =====================================================================
-- AGENDA E APPUNTAMENTI ESTERNI
-- =====================================================================
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 150),
  description text,
  category_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  address text,
  contact_name text,
  contact_company text,
  contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9+()\s./-]{4,30}$'),
  attendee_id uuid,          -- chi della famiglia deve essere presente
  responsible_id uuid,       -- chi se ne occupa
  status public.appointment_status not null default 'scheduled',
  cost numeric(12,2) check (cost is null or cost >= 0),
  bill_id uuid,              -- spesa registrata collegata
  remind_minutes_before int[] not null default '{1440,60}',
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  check (ends_at is null or ends_at >= starts_at),
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id),
  foreign key (household_id, attendee_id) references public.household_members(household_id, user_id) on delete set null (attendee_id),
  foreign key (household_id, responsible_id) references public.household_members(household_id, user_id) on delete set null (responsible_id),
  foreign key (household_id, bill_id) references public.bills(household_id, id) on delete set null (bill_id)
);
create index appointments_household_time_idx on public.appointments(household_id, starts_at);
create index appointments_search_idx on public.appointments using gin (public.search_norm(title || ' ' || coalesce(contact_name, '') || ' ' || coalesce(contact_company, '')) extensions.gin_trgm_ops);


-- =====================================================================
-- RACCOLTA DIFFERENZIATA
-- =====================================================================
create table public.waste_types (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default 'recycle',
  color text not null default '#22C55E' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  unique (household_id, id),
  unique (household_id, name)
);

create table public.waste_schedules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  waste_type_id uuid not null,
  starts_on date not null default current_date,
  recurrence jsonb not null check (public.is_valid_recurrence(recurrence)),
  expose_from time not null default '20:00',  -- quando mettere fuori
  expose_until time,
  responsible_id uuid,
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, waste_type_id) references public.waste_types(household_id, id) on delete cascade,
  foreign key (household_id, responsible_id) references public.household_members(household_id, user_id) on delete set null (responsible_id)
);

-- Eccezioni: new_date null = raccolta annullata quel giorno.
create table public.waste_exceptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  schedule_id uuid not null,
  original_date date not null,
  new_date date,
  note text,
  unique (schedule_id, original_date),
  foreign key (household_id, schedule_id) references public.waste_schedules(household_id, id) on delete cascade
);

-- =====================================================================
-- LISTA DELLA SPESA
-- =====================================================================
create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default 'shopping-cart',
  sort_order int not null default 0,
  is_archived boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (household_id, id)
);

-- Catalogo del nucleo, costruito dall'uso (preferiti, frequenti).
create table public.shopping_products (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  category_id uuid,
  default_unit text,
  is_favorite boolean not null default false,
  purchase_count int not null default 0,
  last_purchased_at timestamptz,
  last_price numeric(10,2),
  unique (household_id, id),
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id)
);
create unique index shopping_products_name_uq on public.shopping_products(household_id, public.search_norm(name));

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  list_id uuid not null,
  product_id uuid,
  name text not null check (char_length(name) between 1 and 100),
  quantity numeric(10,2) check (quantity is null or quantity > 0),
  unit text,
  category_id uuid,
  notes text,
  priority public.priority_level not null default 'medium',
  expected_price numeric(10,2) check (expected_price is null or expected_price >= 0),
  added_by uuid references auth.users(id) on delete set null default auth.uid(),
  is_checked boolean not null default false,
  checked_by uuid references auth.users(id) on delete set null,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, list_id) references public.shopping_lists(household_id, id) on delete cascade,
  foreign key (household_id, product_id) references public.shopping_products(household_id, id) on delete set null (product_id),
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id)
);
create index shopping_items_list_idx on public.shopping_items(list_id, is_checked);

-- Storico acquisti (una riga per ogni spunta).
create table public.shopping_purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  list_id uuid,
  product_id uuid,
  name text not null,
  quantity numeric(10,2),
  unit text,
  price numeric(10,2),
  purchased_by uuid references auth.users(id) on delete set null,
  purchased_at timestamptz not null default now()
);
create index shopping_purchases_household_idx on public.shopping_purchases(household_id, purchased_at desc);

-- Liste riutilizzabili.
create table public.shopping_templates (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (household_id, id)
);

create table public.shopping_template_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  template_id uuid not null,
  name text not null check (char_length(name) between 1 and 100),
  quantity numeric(10,2),
  unit text,
  category_id uuid,
  foreign key (household_id, template_id) references public.shopping_templates(household_id, id) on delete cascade,
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id)
);

-- =====================================================================
-- ATTIVITÀ E PROMEMORIA
-- =====================================================================
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  category_id uuid,
  due_at timestamptz,
  priority public.priority_level not null default 'medium',
  assignee_id uuid,
  status public.task_status not null default 'todo',
  -- ricorrenza: al completamento si crea l'istanza successiva
  recurrence jsonb check (public.is_valid_recurrence(recurrence)),
  previous_task_id uuid references public.tasks(id) on delete set null,
  remind_minutes_before int,
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  check (recurrence is null or due_at is not null),
  foreign key (household_id, category_id) references public.categories(household_id, id) on delete set null (category_id),
  foreign key (household_id, assignee_id) references public.household_members(household_id, user_id) on delete set null (assignee_id)
);
create index tasks_household_due_idx on public.tasks(household_id, due_at) where status in ('todo', 'in_progress');
create index tasks_search_idx on public.tasks using gin (public.search_norm(title || ' ' || coalesce(description, '')) extensions.gin_trgm_ops);

-- =====================================================================
-- COLLEGAMENTI DOCUMENTI ↔ ENTITÀ (allegati)
-- =====================================================================
create table public.document_links (
  household_id uuid not null,
  document_id uuid not null,
  entity_type text not null check (entity_type in
    ('bill', 'bill_payment', 'appointment', 'task', 'chore_occurrence')),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (document_id, entity_type, entity_id),
  foreign key (household_id, document_id) references public.documents(household_id, id) on delete cascade
);
create index document_links_entity_idx on public.document_links(entity_type, entity_id);

-- =====================================================================
-- NOTIFICHE, STORICO ATTIVITÀ, PUSH
-- =====================================================================
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in (
    'chore_assigned', 'chore_due', 'chore_missed',
    'bill_created', 'bill_due',
    'appointment_created', 'appointment_upcoming',
    'shopping_item_added', 'task_assigned', 'task_due',
    'document_expiring', 'waste_reminder', 'member_joined'
  )),
  title text not null,
  body text,
  entity_type text,
  entity_id uuid,
  dedupe_key text,
  read_at timestamptz,
  push_sent_at timestamptz,
  email_sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);
create index notifications_unread_idx on public.notifications(user_id) where read_at is null;

create table public.activity_log (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,          -- created | updated | completed | paid | deleted | ...
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  created_at timestamptz not null default now()
);
create index activity_log_household_idx on public.activity_log(household_id, created_at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- updated_at e blocco cambio nucleo su tutte le tabelle che li hanno
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'documents','chores','chore_occurrences','bill_series','bills',
    'appointments','shopping_items','tasks'
  ] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;

  foreach t in array array[
    'documents','chores','chore_rotation_members','chore_occurrences','bill_series','bills','bill_payments',
    'appointments','waste_types','waste_schedules',
    'waste_exceptions','shopping_lists','shopping_products','shopping_items','shopping_purchases',
    'shopping_templates','shopping_template_items','tasks','document_links','notifications','activity_log'
  ] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.prevent_household_change()', t || '_no_move', t);
  end loop;
end $$;
