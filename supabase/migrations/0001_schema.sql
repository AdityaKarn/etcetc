-- etc. etc. — tables, types and constraints.
-- Money is stored in paise (₹1 = 100) because that is what Razorpay uses.
-- Screening dates and times are Bengaluru wall-clock time; starts_at is the real instant.

create type public.staff_role as enum ('admin', 'editor');
create type public.event_status as enum
  ('draft', 'published', 'booking_open', 'sold_out', 'booking_closed', 'completed', 'cancelled');
create type public.venue_visibility as enum ('public', 'after_booking', 'admin_only');
create type public.booking_status as enum
  ('pending_payment', 'confirmed', 'payment_failed', 'expired', 'cancelled', 'refunded');
create type public.payment_status as enum
  ('unpaid', 'paid', 'failed', 'refund_due', 'refund_pending', 'refunded');
create type public.hold_status as enum ('active', 'converted', 'released', 'expired');
create type public.media_type as enum ('poster', 'event_image', 'photo', 'ephemera');
create type public.media_consent as enum ('not_needed', 'given', 'pending', 'withdrawn');
create type public.block_type as enum
  ('text', 'image', 'gallery', 'poster', 'image_text', 'quote', 'menu', 'video', 'divider');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  role public.staff_role not null default 'editor',
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  screening_number int not null unique check (screening_number > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  edition text,
  film_title text not null check (length(trim(film_title)) > 0),
  film_director text,
  film_year int check (film_year between 1888 and 2200),
  summary text,
  description text,
  blocks jsonb not null default '[]' check (jsonb_typeof(blocks) = 'array'),
  poster_media_id uuid,
  accent_color text not null default '#2f45d8' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  background_color text check (background_color ~ '^#[0-9a-fA-F]{6}$'),
  event_date date not null,
  start_time time not null,
  starts_at timestamptz generated always as ((event_date + start_time) at time zone 'Asia/Kolkata') stored,
  venue_name text,
  venue_address text,
  venue_area text,
  venue_visibility public.venue_visibility not null default 'after_booking',
  ticket_price int not null check (ticket_price >= 100),
  capacity int not null check (capacity > 0),
  max_seats_per_booking int not null default 4 check (max_seats_per_booking > 0),
  booking_opens_at timestamptz,
  booking_closes_at timestamptz,
  status public.event_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (booking_closes_at is null or booking_opens_at is null or booking_closes_at > booking_opens_at)
);
create index events_status_starts_idx on public.events (status, starts_at);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  -- Unguessable. It is the only thing that opens a visitor's booking page.
  access_token uuid not null unique default gen_random_uuid(),
  booking_reference text unique,
  event_id uuid not null references public.events (id) on delete restrict,
  attendee_name text not null check (length(attendee_name) between 1 and 120),
  attendee_email text not null check (length(attendee_email) between 3 and 254),
  attendee_phone text not null check (length(attendee_phone) between 6 and 20),
  seats int not null check (seats > 0),
  amount int not null check (amount >= 0),
  booking_status public.booking_status not null default 'pending_payment',
  payment_status public.payment_status not null default 'unpaid',
  notes text check (length(notes) <= 500),
  needs_attention boolean not null default false,
  attention_reason text,
  admin_notes text,
  confirmed_at timestamptz,
  confirmation_email_sent_at timestamptz,
  confirmation_email_claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (booking_status <> 'confirmed' or booking_reference is not null)
);
create index bookings_event_status_idx on public.bookings (event_id, booking_status);
create index bookings_created_idx on public.bookings (created_at desc);
create index bookings_attention_idx on public.bookings (needs_attention) where needs_attention;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  provider text not null default 'razorpay' check (provider in ('razorpay', 'manual')),
  provider_order_id text,
  provider_payment_id text,
  amount int not null check (amount > 0),
  currency text not null default 'INR',
  payment_status public.payment_status not null default 'unpaid',
  failure_reason text,
  verified_at timestamptz,
  refund_reference text,
  created_at timestamptz not null default now(),
  unique (provider, provider_payment_id)
);
create index payments_booking_idx on public.payments (booking_id);
create index payments_order_idx on public.payments (provider_order_id);

create table public.inventory_holds (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  seats int not null check (seats > 0),
  expires_at timestamptz not null,
  status public.hold_status not null default 'active',
  created_at timestamptz not null default now()
);
create index holds_active_idx on public.inventory_holds (event_id, expires_at) where status = 'active';

create table public.archives (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique references public.events (id) on delete restrict,
  slug text not null unique,
  title text not null,
  introduction text,
  closing_note text,
  screening_date date not null,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.archive_blocks (
  id uuid primary key default gen_random_uuid(),
  archive_id uuid not null references public.archives (id) on delete cascade,
  block_type public.block_type not null,
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object'),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index archive_blocks_order_idx on public.archive_blocks (archive_id, sort_order);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events (id) on delete restrict,
  archive_id uuid references public.archives (id) on delete set null,
  -- Web copy in the public "media" bucket. Null once consent is withdrawn.
  storage_path text,
  -- Untouched upload in the private "originals" bucket.
  original_path text not null,
  media_type public.media_type not null,
  caption text,
  alt_text text not null default '',
  credit text,
  width int not null check (width > 0),
  height int not null check (height > 0),
  consent public.media_consent not null default 'pending',
  featured boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index media_event_idx on public.media (event_id, media_type, sort_order);

alter table public.events
  add constraint events_poster_fk foreign key (poster_media_id) references public.media (id) on delete set null;

-- One row per Razorpay notification, so a repeat delivery is recognised.
create table public.webhook_events (
  id text primary key,
  event_type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 1
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  entity_id uuid,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_entity_idx on public.audit_log (entity_id, created_at desc);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.events for each row execute function public.touch_updated_at();
create trigger touch before update on public.bookings for each row execute function public.touch_updated_at();
create trigger touch before update on public.archives for each row execute function public.touch_updated_at();
create trigger touch before update on public.archive_blocks for each row execute function public.touch_updated_at();
