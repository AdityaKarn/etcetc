-- Behaviour attached to a screening's life: capacity guard, cancellation, completion.

create function public.confirmed_seats(p_event uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(seats), 0)::int from public.bookings
  where event_id = p_event and booking_status = 'confirmed';
$$;

create function public.held_seats(p_event uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(seats), 0)::int from public.inventory_holds
  where event_id = p_event and status = 'active' and expires_at > now();
$$;

create function public.events_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.slug, '') = '' then
    new.slug := 'screening-' || lpad(new.screening_number::text, greatest(3, length(new.screening_number::text)), '0');
  end if;
  if tg_op = 'UPDATE' then
    if new.capacity < old.capacity
       and new.capacity < public.confirmed_seats(new.id) + public.held_seats(new.id) then
      raise exception 'CAPACITY_BELOW_BOOKED';
    end if;
    if old.status = 'cancelled' and new.status <> 'cancelled'
       and exists (select 1 from public.bookings where event_id = new.id) then
      raise exception 'CANCELLED_EVENT_HAS_BOOKINGS';
    end if;
  end if;
  return new;
end $$;
create trigger before_write before insert or update on public.events
  for each row execute function public.events_before_write();

create function public.events_after_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_archive uuid; v_order int := 0;
begin
  if tg_op = 'UPDATE' and old.status = new.status then return null; end if;

  if new.status = 'cancelled' then
    update public.inventory_holds set status = 'released'
      where event_id = new.id and status = 'active';
    update public.bookings set
        booking_status = 'cancelled',
        payment_status = case when payment_status = 'paid' then 'refund_due' else payment_status end,
        needs_attention = needs_attention or payment_status = 'paid',
        attention_reason = case when payment_status = 'paid' then 'Screening cancelled. Refund due.' else attention_reason end
      where event_id = new.id and booking_status in ('pending_payment', 'confirmed');
    insert into public.audit_log (actor, action, entity_id) values (auth.uid(), 'event.cancelled', new.id);
  end if;

  -- A finished screening opens its own scrapbook, with what we already know filled in.
  if new.status = 'completed' then
    insert into public.archives (event_id, slug, title, introduction, screening_date)
      values (new.id, new.slug, new.film_title, new.summary, new.event_date)
      on conflict (event_id) do nothing returning id into v_archive;
    if v_archive is not null then
      insert into public.archive_blocks (archive_id, block_type, content, sort_order)
        values (v_archive, 'poster', '{"layout":{"size":"half","align":"start"}}', v_order);
      if coalesce(new.description, '') <> '' then
        v_order := v_order + 1;
        insert into public.archive_blocks (archive_id, block_type, content, sort_order)
          values (v_archive, 'text', jsonb_build_object('heading', 'About the evening', 'body', new.description,
            'layout', jsonb_build_object('size', 'half', 'align', 'end')), v_order);
      end if;
    end if;
  end if;
  return null;
end $$;
create trigger after_status after insert or update of status on public.events
  for each row execute function public.events_after_status();

-- Replace every block of an entry in one go, so a half-saved scrapbook cannot exist.
create function public.save_archive_blocks(p_archive uuid, p_blocks jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.archives where id = p_archive for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  delete from public.archive_blocks where archive_id = p_archive;
  insert into public.archive_blocks (archive_id, block_type, content, sort_order)
    select p_archive, (b.value ->> 'type')::public.block_type, coalesce(b.value -> 'content', '{}'), (b.ordinality - 1)::int
    from jsonb_array_elements(p_blocks) with ordinality b;
  update public.archives set updated_at = now() where id = p_archive;
end $$;

-- The only seat figures a visitor can ask for, and never for a draft.
create function public.seat_state(p_event uuid) returns table (seats_left int, is_full boolean)
language sql stable security definer set search_path = '' as $$
  select greatest(e.capacity - c.confirmed - public.held_seats(e.id), 0), c.confirmed >= e.capacity
  from public.events e cross join lateral (select public.confirmed_seats(e.id) as confirmed) c
  where e.id = p_event and e.status <> 'draft';
$$;

-- What the public may know about a screening. This view runs with its owner's rights on
-- purpose: the events table itself is closed to visitors, and only these columns get out.
create view public.public_events with (security_barrier = true) as
select
  e.id, e.screening_number, e.slug, e.edition, e.film_title, e.film_director, e.film_year,
  e.summary, e.description, e.blocks, e.accent_color, e.background_color,
  e.event_date, e.start_time, e.starts_at, e.ticket_price, e.max_seats_per_booking,
  e.booking_opens_at, e.booking_closes_at, e.updated_at,
  e.venue_visibility,
  case when e.venue_visibility = 'public' then e.venue_name end as venue_name,
  case when e.venue_visibility = 'public' then e.venue_address end as venue_address,
  case when e.venue_visibility <> 'admin_only' then e.venue_area end as venue_area,
  m.storage_path as poster_path, m.width as poster_width, m.height as poster_height, m.alt_text as poster_alt,
  a.slug as archive_slug,
  s.seats_left,
  case
    when e.status = 'cancelled' then 'cancelled'
    when e.status = 'completed' or e.starts_at < now() then 'past'
    when e.status = 'published' then 'announced'
    when e.status = 'booking_closed' then 'closed'
    when e.status = 'sold_out' or s.is_full then 'sold_out'
    when e.booking_opens_at > now() then 'opens_soon'
    when e.booking_closes_at <= now() then 'closed'
    when s.seats_left <= 0 then 'all_held'
    else 'open'
  end as booking_state
from public.events e
left join public.media m on m.id = e.poster_media_id and m.consent in ('not_needed', 'given')
left join public.archives a on a.event_id = e.id and a.published
cross join lateral public.seat_state(e.id) s
where e.status <> 'draft';
