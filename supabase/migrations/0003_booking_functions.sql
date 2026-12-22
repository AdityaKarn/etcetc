-- Every change to seats and money happens here, inside a transaction that first locks the
-- event row. Two people going for the last seat are therefore handled one after the other.
-- Lock order is always: event, booking, payment.

create function public.new_booking_reference(p_number int) returns text
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea; ref text;
begin
  loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    ref := 'ETC-' || lpad(p_number::text, greatest(3, length(p_number::text)), '0') || '-';
    -- Bytes 9 to 13 of a v4 uuid are fully random.
    for i in 9..13 loop ref := ref || substr(alphabet, get_byte(bytes, i) % 32 + 1, 1); end loop;
    exit when not exists (select 1 from public.bookings where booking_reference = ref);
  end loop;
  return ref;
end $$;

-- Marks overdue holds. Seat counts ignore overdue holds anyway, so this is only tidying.
create function public.expire_holds(p_event uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with overdue as (
    update public.inventory_holds set status = 'expired'
    where status = 'active' and expires_at <= now() and (p_event is null or event_id = p_event)
    returning booking_id
  )
  update public.bookings b set
    booking_status = case when b.payment_status = 'failed' then 'payment_failed'::public.booking_status else 'expired' end
  from overdue o where b.id = o.booking_id and b.booking_status = 'pending_payment';
  get diagnostics n = row_count;
  return n;
end $$;

create function public.create_booking_hold(
  p_event_slug text, p_name text, p_email text, p_phone text,
  p_seats int, p_notes text, p_hold_minutes int
) returns table (booking_id uuid, access_token uuid, amount int, expires_at timestamptz, film_title text, screening_number int)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare e public.events; b public.bookings; v_left int; v_expires timestamptz;
begin
  select * into e from public.events where slug = p_event_slug and status <> 'draft' for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if e.status = 'sold_out' then raise exception 'SOLD_OUT'; end if;
  if e.status <> 'booking_open' or e.starts_at <= now()
     or (e.booking_closes_at is not null and e.booking_closes_at <= now()) then
    raise exception 'BOOKING_CLOSED';
  end if;
  if e.booking_opens_at is not null and e.booking_opens_at > now() then raise exception 'NOT_OPEN_YET'; end if;
  if p_seats is null or p_seats < 1 or p_seats > e.max_seats_per_booking then raise exception 'BAD_SEATS'; end if;

  perform public.expire_holds(e.id);
  if (select count(*) from public.bookings x join public.inventory_holds h on h.booking_id = x.id
      where x.event_id = e.id and lower(x.attendee_email) = lower(p_email) and h.status = 'active') >= 3 then
    raise exception 'TOO_MANY_HOLDS';
  end if;

  v_left := e.capacity - public.confirmed_seats(e.id) - public.held_seats(e.id);
  if v_left <= 0 then
    if public.confirmed_seats(e.id) >= e.capacity then raise exception 'SOLD_OUT'; end if;
    raise exception 'ALL_HELD';
  end if;
  if p_seats > v_left then raise exception 'NOT_ENOUGH_SEATS' using detail = v_left::text; end if;

  v_expires := now() + make_interval(mins => p_hold_minutes);
  insert into public.bookings (event_id, attendee_name, attendee_email, attendee_phone, seats, amount, notes)
    values (e.id, p_name, p_email, p_phone, p_seats, p_seats * e.ticket_price, nullif(trim(p_notes), ''))
    returning * into b;
  insert into public.inventory_holds (event_id, booking_id, seats, expires_at)
    values (e.id, b.id, p_seats, v_expires);
  return query select b.id, b.access_token, b.amount, v_expires, e.film_title, e.screening_number;
end $$;

create function public.attach_payment_order(p_booking uuid, p_order_id text) returns void
language sql security definer set search_path = '' as $$
  insert into public.payments (booking_id, provider_order_id, amount)
  select id, p_order_id, amount from public.bookings where id = p_booking;
$$;

-- Called only after the server has checked the payment with Razorpay. Safe to call any
-- number of times for the same payment: later calls report the first outcome.
create function public.confirm_payment(
  p_order_id text, p_payment_id text, p_amount int, p_currency text
) returns table (outcome text, booking_id uuid)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare e public.events; b public.bookings; p public.payments; h public.inventory_holds; v_left int; v_problem text;
begin
  select * into p from public.payments where provider = 'razorpay' and provider_order_id = p_order_id
    order by created_at limit 1;
  if not found then return query select 'unknown_order'::text, null::uuid; return; end if;

  select ev.* into e from public.events ev join public.bookings x on x.event_id = ev.id
    where x.id = p.booking_id for update of ev;
  select * into b from public.bookings where id = p.booking_id for update;

  -- Same notification again.
  if exists (select 1 from public.payments where provider = 'razorpay'
      and provider_payment_id = p_payment_id and verified_at is not null) then
    return query select case when b.booking_status = 'confirmed' then 'already_confirmed' else 'already_recorded' end, b.id;
    return;
  end if;

  select * into p from public.payments where id = p.id for update;
  if p.verified_at is not null then
    -- The order was already paid by another payment. Keep the record and send this one back.
    insert into public.payments (booking_id, provider_order_id, provider_payment_id, amount, currency, payment_status, verified_at)
      values (b.id, p_order_id, p_payment_id, p_amount, p_currency, 'refund_due', now());
    update public.bookings set needs_attention = true, attention_reason = 'Paid twice. Refund the second payment.' where id = b.id;
    return query select 'duplicate_payment'::text, b.id; return;
  end if;

  update public.payments set provider_payment_id = p_payment_id, amount = p_amount, currency = p_currency,
    payment_status = 'paid', failure_reason = null, verified_at = now() where id = p.id;

  select * into h from public.inventory_holds where booking_id = b.id for update;
  v_left := e.capacity - public.confirmed_seats(e.id) - public.held_seats(e.id)
    + case when h.status = 'active' and h.expires_at > now() then b.seats else 0 end;

  if p_amount <> b.amount or p_currency <> 'INR' then
    v_problem := 'Amount paid does not match the booking.';
  elsif e.status in ('cancelled', 'completed') then
    v_problem := 'Payment arrived after the screening was cancelled or finished. Refund due.';
  elsif b.booking_status = 'cancelled' then
    v_problem := 'Payment arrived after the booking was cancelled. Refund due.';
  elsif v_left < b.seats then
    v_problem := 'Payment arrived after the hold ran out and the seats are gone. Refund due.';
  end if;

  if v_problem is not null then
    update public.payments set payment_status = 'refund_due' where id = p.id;
    if h.status = 'active' then
      update public.inventory_holds set status = 'released' where id = h.id;
    end if;
    update public.bookings set
      booking_status = case when booking_status = 'pending_payment' then 'expired' else booking_status end,
      payment_status = 'refund_due', needs_attention = true, attention_reason = v_problem where id = b.id;
    return query select 'needs_refund'::text, b.id; return;
  end if;

  update public.inventory_holds set status = 'converted' where id = h.id;
  update public.bookings set booking_status = 'confirmed', payment_status = 'paid', confirmed_at = now(),
    booking_reference = coalesce(booking_reference, public.new_booking_reference(e.screening_number)) where id = b.id;
  return query select 'confirmed'::text, b.id;
end $$;

-- Razorpay lets a visitor try again inside the same checkout, so a failed attempt is noted
-- but the seats stay held until the visitor leaves or the hold runs out.
create function public.record_payment_failure(p_order_id text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_booking uuid;
begin
  update public.payments set payment_status = 'failed', failure_reason = left(p_reason, 300)
    where provider = 'razorpay' and provider_order_id = p_order_id and verified_at is null
    returning booking_id into v_booking;
  update public.bookings set payment_status = 'failed',
      booking_status = case when booking_status = 'expired' then 'payment_failed' else booking_status end
    where id = v_booking and payment_status = 'unpaid';
end $$;

-- The visitor closed the checkout: give the seats back straight away.
create function public.release_booking(p_token uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_event uuid;
begin
  select id, event_id into v_id, v_event from public.bookings where access_token = p_token;
  if not found then return; end if;
  perform 1 from public.events where id = v_event for update;
  update public.bookings set booking_status =
      case when payment_status = 'failed' then 'payment_failed'::public.booking_status else 'expired' end
    where id = v_id and booking_status = 'pending_payment';
  if found then
    update public.inventory_holds set status = 'released' where booking_id = v_id and status = 'active';
  end if;
end $$;

-- Only one caller wins the right to send a confirmation. A claim that never finished frees up after 5 minutes.
create function public.claim_confirmation_email(p_booking uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.bookings set confirmation_email_claimed_at = now()
    where id = p_booking and booking_status = 'confirmed' and confirmation_email_sent_at is null
      and (confirmation_email_claimed_at is null or confirmation_email_claimed_at < now() - interval '5 minutes');
  return found;
end $$;

create function public.record_refund(p_payment_id text, p_refund_id text, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.payments; b public.bookings;
begin
  select x.* into b from public.bookings x join public.payments y on y.booking_id = x.id
    where y.provider = 'razorpay' and y.provider_payment_id = p_payment_id;
  if not found then return; end if;
  perform 1 from public.events where id = b.event_id for update;
  select * into b from public.bookings where id = b.id for update;
  select * into p from public.payments where provider = 'razorpay' and provider_payment_id = p_payment_id for update;
  if p.payment_status = 'refunded' then return; end if;
  update public.payments set refund_reference = p_refund_id,
    payment_status = case when p_done then 'refunded'::public.payment_status else 'refund_pending' end where id = p.id;

  if exists (select 1 from public.payments where booking_id = b.id and id <> p.id and payment_status = 'paid') then
    -- This was a second payment; the booking itself still stands on the first.
    if p_done then update public.bookings set needs_attention = false, attention_reason = null where id = b.id; end if;
  elsif p_done and exists (select 1 from public.payments where booking_id = b.id and id <> p.id
      and payment_status in ('refund_due', 'refund_pending')) then
    null; -- More money is still owed, so the booking stays open for follow-up.
  else
    update public.bookings set
      payment_status = case when p_done then 'refunded'::public.payment_status else 'refund_pending' end,
      booking_status = case when p_done then 'refunded'::public.booking_status
                            when booking_status = 'confirmed' then 'cancelled' else booking_status end,
      needs_attention = needs_attention and not p_done,
      attention_reason = case when p_done then null else attention_reason end
    where id = b.id;
  end if;
end $$;

create function public.record_refund_failure(p_payment_id text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_booking uuid;
begin
  update public.payments set payment_status = 'refund_due', failure_reason = left(p_reason, 300)
    where provider = 'razorpay' and provider_payment_id = p_payment_id and payment_status = 'refund_pending'
    returning booking_id into v_booking;
  update public.bookings set needs_attention = true, attention_reason = 'Refund failed at Razorpay. Try again.',
    payment_status = case when payment_status = 'refund_pending' then 'refund_due' else payment_status end
    where id = v_booking;
end $$;

create function public.hit_rate_limit(p_key text, p_limit int, p_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.rate_limits as r (key) values (p_key)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_seconds) then now() else r.window_start end
  returning hits into n;
  return n <= p_limit;
end $$;

-- Returns true if this notification still needs handling.
create function public.begin_webhook(p_id text, p_type text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.webhook_events (id, event_type) values (p_id, p_type) on conflict (id) do nothing;
  return exists (select 1 from public.webhook_events where id = p_id and processed_at is null);
end $$;

create function public.run_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_holds int; v_done int;
begin
  v_holds := public.expire_holds();
  update public.events set status = 'completed'
    where status in ('published', 'booking_open', 'sold_out', 'booking_closed')
      and starts_at < now() - interval '6 hours';
  get diagnostics v_done = row_count;
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.webhook_events where received_at < now() - interval '90 days';
  return jsonb_build_object('expired_holds', v_holds, 'completed_events', v_done);
end $$;

-- When a booking becomes owed a refund, so does the payment behind it.
create function public.bookings_after_payment_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.payments set payment_status = 'refund_due' where booking_id = new.id and payment_status = 'paid';
  return null;
end $$;
create trigger after_payment_status after update of payment_status on public.bookings
  for each row when (old.payment_status = 'paid' and new.payment_status = 'refund_due')
  execute function public.bookings_after_payment_status();

-- Admin actions. They run as the signed-in person and check the role themselves.

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;
create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()));
$$;

create function public.admin_cancel_booking(p_booking uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_event uuid; b public.bookings;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select event_id into v_event from public.bookings where id = p_booking;
  perform 1 from public.events where id = v_event for update;
  select * into b from public.bookings where id = p_booking for update;
  if b.booking_status not in ('pending_payment', 'confirmed') then raise exception 'NOT_CANCELLABLE'; end if;
  update public.inventory_holds set status = 'released' where booking_id = p_booking and status = 'active';
  update public.bookings set booking_status = 'cancelled',
    payment_status = case when b.payment_status = 'paid' then 'refund_due' else b.payment_status end,
    needs_attention = b.payment_status = 'paid',
    attention_reason = case when b.payment_status = 'paid' then 'Booking cancelled. Refund due.' end
    where id = p_booking;
  insert into public.audit_log (actor, action, entity_id, detail)
    values (auth.uid(), 'booking.cancelled', p_booking, jsonb_build_object('reason', p_reason));
end $$;

-- For money that genuinely arrived another way (UPI to the owner, cash). Leaves a paper trail.
create function public.admin_reconcile_payment(p_booking uuid, p_reference text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; b public.bookings; v_event uuid;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if length(trim(coalesce(p_reference, ''))) < 4 or length(trim(coalesce(p_note, ''))) < 10 then
    raise exception 'RECONCILE_NEEDS_PROOF';
  end if;
  select event_id into v_event from public.bookings where id = p_booking;
  select * into e from public.events where id = v_event for update;
  select * into b from public.bookings where id = p_booking for update;
  if b.booking_status not in ('pending_payment', 'payment_failed', 'expired')
     or b.payment_status not in ('unpaid', 'failed') then raise exception 'NOT_RECONCILABLE'; end if;
  if e.status in ('cancelled', 'completed') then raise exception 'BOOKING_CLOSED'; end if;
  update public.inventory_holds set status = 'released' where booking_id = p_booking and status = 'active';
  if e.capacity - public.confirmed_seats(e.id) - public.held_seats(e.id) < b.seats then raise exception 'SOLD_OUT'; end if;
  insert into public.payments (booking_id, provider, provider_payment_id, amount, payment_status, verified_at)
    values (p_booking, 'manual', trim(p_reference), b.amount, 'paid', now());
  update public.bookings set booking_status = 'confirmed', payment_status = 'paid', confirmed_at = now(),
    booking_reference = coalesce(booking_reference, public.new_booking_reference(e.screening_number)) where id = p_booking;
  insert into public.audit_log (actor, action, entity_id, detail) values (auth.uid(), 'payment.reconciled_manually',
    p_booking, jsonb_build_object('reference', trim(p_reference), 'note', trim(p_note), 'amount', b.amount));
end $$;

-- A late payment that found no seats can still be honoured if seats have since opened up.
create function public.admin_honour_late_payment(p_booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; b public.bookings; v_event uuid; v_paid int;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select event_id into v_event from public.bookings where id = p_booking;
  select * into e from public.events where id = v_event for update;
  select * into b from public.bookings where id = p_booking for update;
  select amount into v_paid from public.payments where booking_id = p_booking
    and verified_at is not null and payment_status = 'refund_due' for update limit 1;
  if v_paid is null or v_paid <> b.amount or b.payment_status <> 'refund_due'
     or b.booking_status not in ('expired', 'payment_failed') then raise exception 'NOT_RECONCILABLE'; end if;
  if e.status in ('cancelled', 'completed') then raise exception 'BOOKING_CLOSED'; end if;
  if e.capacity - public.confirmed_seats(e.id) - public.held_seats(e.id) < b.seats then raise exception 'SOLD_OUT'; end if;
  update public.payments set payment_status = 'paid' where booking_id = p_booking and payment_status = 'refund_due';
  update public.bookings set booking_status = 'confirmed', payment_status = 'paid', confirmed_at = now(),
    needs_attention = false, attention_reason = null,
    booking_reference = coalesce(booking_reference, public.new_booking_reference(e.screening_number)) where id = p_booking;
  insert into public.audit_log (actor, action, entity_id) values (auth.uid(), 'payment.late_honoured', p_booking);
end $$;

create function public.admin_record_manual_refund(p_booking uuid, p_reference text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if length(trim(coalesce(p_reference, ''))) < 4 then raise exception 'RECONCILE_NEEDS_PROOF'; end if;
  perform 1 from public.bookings where id = p_booking and payment_status = 'refund_due' for update;
  if not found then raise exception 'NOT_RECONCILABLE'; end if;
  update public.payments set payment_status = 'refunded', refund_reference = trim(p_reference)
    where booking_id = p_booking and verified_at is not null and payment_status in ('paid', 'refund_due');
  update public.bookings set payment_status = 'refunded', booking_status = 'refunded',
    needs_attention = false, attention_reason = null where id = p_booking;
  insert into public.audit_log (actor, action, entity_id, detail)
    values (auth.uid(), 'refund.recorded_manually', p_booking, jsonb_build_object('reference', trim(p_reference)));
end $$;

create function public.admin_annotate_booking(p_booking uuid, p_flag boolean, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  update public.bookings set needs_attention = p_flag, admin_notes = nullif(trim(p_notes), ''),
    attention_reason = case when p_flag then coalesce(attention_reason, 'Marked for follow-up.') end
    where id = p_booking;
end $$;

create function public.admin_event_counts()
returns table (event_id uuid, confirmed int, held int, pending int, refunds_due int)
language sql stable security definer set search_path = '' as $$
  select e.id, public.confirmed_seats(e.id), public.held_seats(e.id),
    (select count(*)::int from public.bookings b where b.event_id = e.id and b.booking_status = 'pending_payment'),
    (select count(*)::int from public.payments p join public.bookings b on b.id = p.booking_id
      where b.event_id = e.id and p.payment_status = 'refund_due')
  from public.events e where public.is_admin();
$$;
