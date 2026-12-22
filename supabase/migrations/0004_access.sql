-- Who may touch what. Everything is closed first, then opened one thing at a time.

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.inventory_holds enable row level security;
alter table public.archives enable row level security;
alter table public.archive_blocks enable row level security;
alter table public.media enable row level security;
alter table public.webhook_events enable row level security;
alter table public.rate_limits enable row level security;
alter table public.audit_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Helpers used inside policies.
create function public.event_is_public(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events where id = p_event and status <> 'draft');
$$;
create function public.event_archive_is_public(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.archives where event_id = p_event and published);
$$;
create function public.archive_is_public(p_archive uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.archives where id = p_archive and published);
$$;
revoke execute on function public.event_is_public(uuid), public.event_archive_is_public(uuid), public.archive_is_public(uuid) from public;
grant execute on function public.event_is_public(uuid), public.event_archive_is_public(uuid), public.archive_is_public(uuid),
  public.seat_state(uuid), public.is_admin(), public.is_staff() to anon, authenticated, service_role;

-- Visitors
grant select on public.public_events to anon, authenticated;
grant select on public.archives, public.archive_blocks to anon;
grant select (id, event_id, storage_path, media_type, caption, alt_text, credit, width, height, featured, sort_order, created_at, consent)
  on public.media to anon;

create policy "published archives are public" on public.archives for select to anon, authenticated using (published);
create policy "blocks of published archives are public" on public.archive_blocks for select to anon, authenticated
  using (public.archive_is_public(archive_id));
create policy "cleared media of public screenings is public" on public.media for select to anon, authenticated using (
  consent in ('not_needed', 'given') and storage_path is not null and (
    (media_type in ('poster', 'event_image') and public.event_is_public(event_id))
    or public.event_archive_is_public(event_id)
  )
);

-- Staff (admins and editors) look after the archive and the media library.
grant select on public.profiles, public.events to authenticated;
grant select, insert, update, delete on public.archives, public.archive_blocks, public.media to authenticated;
grant execute on function public.save_archive_blocks(uuid, jsonb) to authenticated;

create policy "people see their own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "admins see all profiles" on public.profiles for select to authenticated using ((select public.is_admin()));
create policy "staff read events" on public.events for select to authenticated using ((select public.is_staff()));
create policy "staff manage archives" on public.archives for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "staff manage blocks" on public.archive_blocks for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "staff manage media" on public.media for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

-- Admins only: screenings and anything with guests or money in it. Bookings and payments are
-- read-only even for admins; the admin_* functions are the only way to change them.
grant insert, update, delete on public.events to authenticated;
grant select on public.bookings, public.payments, public.inventory_holds, public.audit_log to authenticated;
create policy "admins create events" on public.events for insert to authenticated with check ((select public.is_admin()));
create policy "admins update events" on public.events for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins delete events" on public.events for delete to authenticated using ((select public.is_admin()));
create policy "admins read bookings" on public.bookings for select to authenticated using ((select public.is_admin()));
create policy "admins read payments" on public.payments for select to authenticated using ((select public.is_admin()));
create policy "admins read holds" on public.inventory_holds for select to authenticated using ((select public.is_admin()));
create policy "admins read audit log" on public.audit_log for select to authenticated using ((select public.is_admin()));
grant execute on function
  public.admin_cancel_booking(uuid, text), public.admin_reconcile_payment(uuid, text, text),
  public.admin_honour_late_payment(uuid), public.admin_record_manual_refund(uuid, text),
  public.admin_annotate_booking(uuid, boolean, text), public.admin_event_counts() to authenticated;

-- Storage: untouched uploads stay private; web copies are served from a public bucket that
-- only the server writes to.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('originals', 'originals', false, 41943040, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/tiff']),
  ('media', 'media', true, 15728640, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy "staff upload originals" on storage.objects for insert to authenticated
  with check (bucket_id = 'originals' and (select public.is_staff()));
create policy "staff read originals" on storage.objects for select to authenticated
  using (bucket_id = 'originals' and (select public.is_staff()));

-- Tidy up every five minutes where pg_cron is available (it is on Supabase).
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('etcetc-housekeeping', '*/5 * * * *', 'select public.run_housekeeping()');
  end if;
exception when others then raise notice 'pg_cron not enabled: %', sqlerrm;
end $$;
