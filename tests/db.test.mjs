// Exercises the booking rules directly in Postgres, including real concurrency.
// Run against a local Supabase: DATABASE_URL=... npm run test:db
// It creates screenings numbered 9000 and up and removes them afterwards.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const url = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("These tests only run against a local database.");
const pool = new pg.Pool({ connectionString: url, max: 40 });
const q = async (text, args) => (await pool.query(text, args)).rows;
let next = 9000;

async function clean() {
  const mine = "(select id from events where screening_number >= 9000)";
  await q(`delete from payments where booking_id in (select id from bookings where event_id in ${mine})`);
  await q(`delete from bookings where event_id in ${mine}`);
  await q(`delete from media where event_id in ${mine}`);
  await q(`delete from archives where event_id in ${mine}`);
  await q(`delete from events where screening_number >= 9000`);
  await q(`delete from webhook_events where id like 'test_%'`);
  await q(`delete from auth.users where email like '%@dbtest.local'`);
}
before(clean);
after(async () => { await clean(); await pool.end(); });

async function event(over = {}) {
  const e = { capacity: 5, status: "booking_open", max: 4, date: "2099-01-01", ...over };
  const n = next++;
  const [row] = await q(
    `insert into events (screening_number, slug, film_title, description, event_date, start_time, ticket_price, capacity, max_seats_per_booking, status, venue_name, venue_address, venue_visibility)
     values ($1, '', 'Test film', 'A test.', $2, '19:00', 50000, $3, $4, $5, 'Secret flat', '12 Hidden Lane', 'after_booking') returning *`,
    [n, e.date, e.capacity, e.max, e.status]);
  return row;
}
const hold = (slug, seats = 1, email = `${Math.random()}@x.in`, mins = 10) =>
  q("select * from create_booking_hold($1,'A Guest',$2,'9999999999',$3,'',$4)", [slug, email, seats, mins]).then((r) => r[0]);
async function held(slug, seats, email, mins) {
  const h = await hold(slug, seats, email, mins);
  h.order = `order_${h.booking_id}`;
  await q("select attach_payment_order($1,$2)", [h.booking_id, h.order]);
  return h;
}
const pay = (h, id = `pay_${h.booking_id}`, amount = h.amount) =>
  q("select * from confirm_payment($1,$2,$3,'INR')", [h.order, id, amount]).then((r) => r[0].outcome);
const booking = (h) => q("select * from bookings where id=$1", [h.booking_id]).then((r) => r[0]);
const expire = (h) => q("update inventory_holds set expires_at = now() - interval '1 minute' where booking_id=$1", [h.booking_id]);
const seats = (e) => q("select confirmed_seats($1) c, held_seats($1) h", [e.id]).then((r) => r[0]);

test("60 people racing for 5 seats: exactly 5 holds", async () => {
  const e = await event();
  const r = await Promise.allSettled(Array.from({ length: 60 }, () => hold(e.slug)));
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 5);
  for (const x of r) if (x.status === "rejected") assert.match(x.reason.message, /ALL_HELD/);
  assert.deepEqual(await seats(e), { c: 0, h: 5 });
});

test("racing with mixed party sizes never oversells", async () => {
  const e = await event({ capacity: 11 });
  await Promise.allSettled(Array.from({ length: 40 }, (_, i) => hold(e.slug, (i % 4) + 1)));
  const s = await seats(e);
  assert.ok(s.h <= 11 && s.h > 7, `held ${s.h}`);
});

test("the same payment delivered 20 times at once confirms once", async () => {
  const e = await event();
  const h = await held(e.slug, 2);
  const outcomes = await Promise.all(Array.from({ length: 20 }, () => pay(h)));
  assert.equal(outcomes.filter((o) => o === "confirmed").length, 1);
  assert.equal(outcomes.filter((o) => o === "already_confirmed").length, 19);
  assert.deepEqual(await seats(e), { c: 2, h: 0 });
  assert.match((await booking(h)).booking_reference, /^ETC-\d+-[A-Z2-9]{5}$/);
  assert.equal((await q("select count(*)::int n from payments where booking_id=$1", [h.booking_id]))[0].n, 1);
});

test("submitting the form alone confirms nothing", async () => {
  const e = await event();
  const h = await held(e.slug, 1);
  const b = await booking(h);
  assert.equal(b.booking_status, "pending_payment");
  assert.equal(b.booking_reference, null);
});

test("late payment is honoured when seats remain", async () => {
  const e = await event();
  const h = await held(e.slug, 2);
  await expire(h);
  await q("select expire_holds()");
  assert.equal((await booking(h)).booking_status, "expired");
  assert.equal(await pay(h), "confirmed");
});

test("late payment with no seats is flagged, never oversold", async () => {
  const e = await event({ capacity: 2 });
  const a = await held(e.slug, 2);
  await expire(a);
  const b = await held(e.slug, 2);
  assert.equal(await pay(b), "confirmed");
  assert.equal(await pay(a), "needs_refund");
  assert.equal(await pay(a), "already_recorded");
  const x = await booking(a);
  assert.deepEqual([x.booking_status, x.payment_status, x.needs_attention], ["expired", "refund_due", true]);
  assert.equal((await seats(e)).c, 2);
});

test("two late payments racing for the last seats: one wins", async () => {
  const e = await event({ capacity: 2 });
  const a = await held(e.slug, 2); await expire(a);
  const b = await held(e.slug, 2); await expire(b);
  assert.deepEqual((await Promise.all([pay(a), pay(b)])).sort(), ["confirmed", "needs_refund"]);
  assert.equal((await seats(e)).c, 2);
});

test("a second payment on one order is recorded for refund and the booking stands", async () => {
  const e = await event();
  const h = await held(e.slug, 1);
  await pay(h, "pay_first" + h.booking_id);
  assert.equal(await pay(h, "pay_second" + h.booking_id), "duplicate_payment");
  let b = await booking(h);
  assert.deepEqual([b.booking_status, b.needs_attention], ["confirmed", true]);
  await q("select record_refund($1,'rfnd_1',true)", ["pay_second" + h.booking_id]);
  b = await booking(h);
  assert.deepEqual([b.booking_status, b.payment_status, b.needs_attention], ["confirmed", "paid", false]);
});

test("cancelling a twice-paid booking owes both payments, and closes only when both are back", async () => {
  const e = await event();
  const h = await held(e.slug, 1);
  await pay(h, "pay_a" + h.booking_id); await pay(h, "pay_b" + h.booking_id);
  await q("update events set status='cancelled' where id=$1", [e.id]);
  assert.equal((await q("select count(*)::int n from payments where booking_id=$1 and payment_status='refund_due'", [h.booking_id]))[0].n, 2);
  await q("select record_refund($1,'rfnd_a',true)", ["pay_a" + h.booking_id]);
  assert.equal((await booking(h)).payment_status, "refund_due");
  await q("select record_refund($1,'rfnd_b',true)", ["pay_b" + h.booking_id]);
  assert.equal((await booking(h)).payment_status, "refunded");
});

test("wrong amount is not confirmed", async () => {
  const e = await event();
  const h = await held(e.slug, 2);
  assert.equal(await pay(h, undefined, 100), "needs_refund");
});

test("failed attempt keeps the hold; leaving releases it; retry works", async () => {
  const e = await event({ capacity: 1 });
  const h = await held(e.slug, 1);
  await q("select record_payment_failure($1,'Card declined')", [h.order]);
  assert.deepEqual(await seats(e), { c: 0, h: 1 });
  await q("select release_booking($1)", [h.access_token]);
  assert.equal((await booking(h)).booking_status, "payment_failed");
  assert.deepEqual(await seats(e), { c: 0, h: 0 });
  const again = await held(e.slug, 1);
  assert.equal(await pay(again), "confirmed");
});

test("releasing cannot undo a confirmed booking", async () => {
  const e = await event();
  const h = await held(e.slug, 1);
  await pay(h);
  await q("select release_booking($1)", [h.access_token]);
  assert.equal((await booking(h)).booking_status, "confirmed");
});

test("cancelling a screening frees holds, marks refunds, and a payment in flight is flagged", async () => {
  const e = await event();
  const paid = await held(e.slug, 1); await pay(paid);
  const flight = await held(e.slug, 1);
  await q("update events set status='cancelled' where id=$1", [e.id]);
  const p = await booking(paid);
  assert.deepEqual([p.booking_status, p.payment_status], ["cancelled", "refund_due"]);
  assert.equal(await pay(flight), "needs_refund");
  await q("select record_refund($1,'rfnd_2',false)", ["pay_" + paid.booking_id]);
  assert.equal((await booking(paid)).payment_status, "refund_pending");
  await q("select record_refund($1,'rfnd_2',true)", ["pay_" + paid.booking_id]);
  await q("select record_refund($1,'rfnd_2',false)", ["pay_" + paid.booking_id]); // late, out of order
  assert.deepEqual([(await booking(paid)).booking_status, (await booking(paid)).payment_status], ["refunded", "refunded"]);
  await assert.rejects(q("update events set status='booking_open' where id=$1", [e.id]), /CANCELLED_EVENT_HAS_BOOKINGS/);
});

test("closed, draft, early, past and oversized bookings are refused", async () => {
  for (const [over, err] of [[{ status: "draft" }, /NOT_FOUND/], [{ status: "booking_closed" }, /BOOKING_CLOSED/],
    [{ status: "published" }, /BOOKING_CLOSED/], [{ status: "sold_out" }, /SOLD_OUT/], [{ date: "2020-01-01" }, /BOOKING_CLOSED/]]) {
    await assert.rejects(hold((await event(over)).slug), err);
  }
  const e = await event();
  await assert.rejects(hold(e.slug, 5), /BAD_SEATS/);
  await assert.rejects(hold(e.slug, 0), /BAD_SEATS/);
  await q("update events set booking_opens_at = now() + interval '1 day' where id=$1", [e.id]);
  await assert.rejects(hold(e.slug, 1), /NOT_OPEN_YET/);
});

test("capacity cannot drop below what is booked", async () => {
  const e = await event();
  const h = await held(e.slug, 3); await pay(h);
  await assert.rejects(q("update events set capacity=2 where id=$1", [e.id]), /CAPACITY_BELOW_BOOKED/);
  await q("update events set capacity=3 where id=$1", [e.id]);
});

test("a finished screening opens a draft archive once, and housekeeping does it unprompted", async () => {
  const e = await event({ date: "2020-01-01" });
  await q("select run_housekeeping()");
  const [a] = await q("select * from archives where event_id=$1", [e.id]);
  assert.equal(a.published, false);
  assert.equal(a.title, "Test film");
  assert.equal((await q("select count(*)::int n from archive_blocks where archive_id=$1", [a.id]))[0].n, 2);
});

test("webhook ids are remembered and the email is claimed once", async () => {
  const id = "test_" + Math.random();
  assert.equal((await q("select begin_webhook($1,'x') ok", [id]))[0].ok, true);
  await q("update webhook_events set processed_at=now() where id=$1", [id]);
  assert.equal((await q("select begin_webhook($1,'x') ok", [id]))[0].ok, false);
  const e = await event(); const h = await held(e.slug, 1); await pay(h);
  const c = await Promise.all(Array.from({ length: 8 }, () => q("select claim_confirmation_email($1) ok", [h.booking_id])));
  assert.equal(c.filter((r) => r[0].ok).length, 1);
});

// ---- access rules -------------------------------------------------------------

async function as(role, uid, fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: uid, role })]);
    await c.query(`set local role ${role}`);
    return await fn(async (t, a) => {
      await c.query("savepoint s");
      try { const r = await c.query(t, a); return r; } catch (e) { await c.query("rollback to s"); throw e; }
    });
  } finally { await c.query("rollback"); c.release(); }
}
async function user(role) {
  const id = crypto.randomUUID();
  await q("insert into auth.users (id,email,aud,role) values ($1,$2,'authenticated','authenticated')", [id, id + "@dbtest.local"]);
  if (role) await q("insert into profiles (id,email,role) values ($1,'x',$2)", [id, role]);
  return id;
}

test("visitors: no private tables, no booking functions, no venue, no drafts", async () => {
  const e = await event(); const d = await event({ status: "draft" });
  await as("anon", null, async (x) => {
    for (const t of ["events", "bookings", "payments", "inventory_holds", "profiles", "audit_log", "webhook_events", "rate_limits"])
      await assert.rejects(x(`select * from ${t}`), /permission denied/, t);
    await assert.rejects(x("select original_path from media"), /permission denied/);
    for (const f of ["confirm_payment('a','b',1,'INR')", "create_booking_hold('a','b','c','d',1,'',10)", "run_housekeeping()",
      `admin_cancel_booking('${e.id}','x')`, `confirmed_seats('${e.id}')`, "record_refund('a','b',true)"])
      await assert.rejects(x(`select * from ${f}`), /permission denied/, f);
    const r = await x("select * from public_events where id = any($1)", [[e.id, d.id]]);
    assert.equal(r.rowCount, 1);
    assert.equal(r.rows[0].venue_name, null);
    assert.equal(r.rows[0].venue_address, null);
    assert.ok(!("capacity" in r.rows[0]));
  });
});

test("signed in without a staff profile sees nothing; editors see no guests; admins cannot edit bookings by hand", async () => {
  const e = await event(); const h = await held(e.slug, 1); await pay(h);
  await as("authenticated", await user(null), async (x) => {
    assert.equal((await x("select * from events")).rowCount, 0);
    assert.equal((await x("select * from bookings")).rowCount, 0);
    await assert.rejects(x("insert into profiles (id,email,role) values (auth.uid(),'x','admin')"), /permission denied/);
    await assert.rejects(x("select admin_cancel_booking($1,'x')", [h.booking_id]), /FORBIDDEN/);
  });
  await as("authenticated", await user("editor"), async (x) => {
    assert.ok((await x("select * from events")).rowCount > 0);
    assert.equal((await x("select * from bookings")).rowCount, 0);
    assert.equal((await x("update events set film_title='x' where id=$1", [e.id])).rowCount, 0);
    await assert.rejects(x("update profiles set role='admin' where id=auth.uid()"), /permission denied/);
  });
  await as("authenticated", await user("admin"), async (x) => {
    assert.ok((await x("select * from bookings")).rowCount > 0);
    await assert.rejects(x("update bookings set payment_status='paid'"), /permission denied/);
    await assert.rejects(x("select confirm_payment('a','b',1,'INR')"), /permission denied/);
    await assert.rejects(x("select admin_reconcile_payment($1,'x','y')", [h.booking_id]), /RECONCILE_NEEDS_PROOF/);
    await x("select admin_cancel_booking($1,'asked to')", [h.booking_id]);
    assert.equal((await x("select payment_status from bookings where id=$1", [h.booking_id])).rows[0].payment_status, "refund_due");
  });
});

test("manual reconciliation needs proof, checks seats and is logged", async () => {
  const e = await event({ capacity: 1 }); const h = await held(e.slug, 1); const uid = await user("admin");
  await as("authenticated", uid, async (x) => {
    await x("select admin_reconcile_payment($1,'UPI-12345','Paid adi directly by UPI')", [h.booking_id]);
    assert.equal((await x("select booking_status from bookings where id=$1", [h.booking_id])).rows[0].booking_status, "confirmed");
    assert.equal((await x("select count(*)::int n from audit_log where entity_id=$1", [h.booking_id])).rows[0].n, 1);
  });
});

test("photos only show once the archive is published and consent is clear", async () => {
  const e = await event({ status: "completed", date: "2020-01-01" });
  const add = (type, consent) => q(`insert into media (event_id,storage_path,original_path,media_type,width,height,consent)
    values ($1,'p','o',$2,1,1,$3)`, [e.id, type, consent]);
  await add("photo", "given"); await add("photo", "pending"); await add("photo", "withdrawn"); await add("poster", "not_needed");
  const seen = () => as("anon", null, async (x) => (await x("select id from media where event_id=$1", [e.id])).rowCount);
  assert.equal(await seen(), 1);
  await q("update archives set published=true where event_id=$1", [e.id]);
  assert.equal(await seen(), 2);
});
