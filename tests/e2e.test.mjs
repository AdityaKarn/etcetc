// Drives the built site in a real browser against a local Supabase, with stand-ins for Razorpay and Resend.
// See README, "Tests". Never point this at a live project: it creates and changes bookings.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { chromium } from "playwright";
import { emails, KEY_SECRET, orders, pay, payments, refunds, sign, start, webhook } from "./stand-ins.mjs";

const BASE = "http://localhost:3000";
const pool = new pg.Pool({ connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
const q = async (t, a) => (await pool.query(t, a)).rows;
let server, browser, admin;
const until = async (fn, what) => { for (let i = 0; i < 60; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } throw new Error("Timed out: " + what); };

/** Replaces Razorpay's window with one that does what each test says. */
async function visitor(mode, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.exposeFunction("__pay", (orderId) => { const p = pay(orderId); return { razorpay_order_id: orderId, razorpay_payment_id: p.id, razorpay_signature: sign(`${orderId}|${p.id}`, KEY_SECRET) }; });
  await page.route("https://checkout.razorpay.com/**", (r) => r.fulfill({
    contentType: "text/javascript",
    body: `window.Razorpay = class { constructor(o){this.o=o; window.__last=o} async open(){ const m=${JSON.stringify(mode)};
      if(m==="pay") this.o.handler(await window.__pay(this.o.order_id));
      if(m==="forge") this.o.handler({razorpay_order_id:this.o.order_id, razorpay_payment_id:"pay_fake", razorpay_signature:"0".repeat(64)});
      if(m==="close") this.o.modal.ondismiss(); } }`,
  }));
  return page;
}
async function fill(page, name, seats = 1) {
  await page.goto(BASE + "/events/screening-006");
  for (let i = 1; i < seats; i++) await page.getByRole("button", { name: "One more seat" }).click();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(name.toLowerCase().replace(/\W/g, "") + "@example.com");
  await page.getByLabel("Phone").fill("+91 98765 43210");
  await page.getByRole("button", { name: /^Pay/ }).click();
}
const rowFor = async (name) => (await q("select b.*, p.provider_order_id oid from bookings b left join payments p on p.booking_id=b.id where attendee_name=$1 order by b.created_at desc limit 1", [name]))[0];

before(async () => {
  server = await start();
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  admin = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  admin.setDefaultTimeout(10000);
});
after(async () => { await browser?.close(); server?.close(); await pool.end(); });

test("a visitor books three seats and gets a reference, the address and one email", async () => {
  const page = await visitor("pay");
  await page.goto(BASE + "/events/screening-006");
  assert.ok(!(await page.content()).includes("12 Example Street"), "address must stay private before booking");
  await fill(page, "Meera Test", 3);
  await page.waitForURL(/\/booking\//);
  await page.getByRole("heading", { name: "You're in." }).waitFor();
  const text = await page.locator("main").innerText();
  assert.match(text, /ETC-006-[A-Z2-9]{5}/);
  assert.match(text, /12 Example Street/);
  assert.match(text, /₹1,800/);
  await until(() => emails.length, "email");
  const p = [...payments.values()].at(-1);
  const all = await Promise.all([webhook(BASE, "payment.captured", p), webhook(BASE, "order.paid", p), webhook(BASE, "payment.captured", p, "payment", "evt_same"), webhook(BASE, "payment.captured", p, "payment", "evt_same")]);
  assert.ok(all.every((r) => r.ok));
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to[0], "meeratest@example.com");
  assert.match(emails[0].html, /12 Example Street/);
  assert.equal((await q("select count(*)::int n from bookings where attendee_name='Meera Test' and booking_status='confirmed'"))[0].n, 1);
});

test("closing the payment window frees the seats and allows another go", async () => {
  const page = await visitor("close");
  await fill(page, "Closes Window", 2);
  await page.getByText("You closed the payment window").waitFor();
  await until(async () => (await rowFor("Closes Window")).booking_status === "expired", "release");
  assert.equal((await q("select held_seats(id) h from events where slug='screening-006'"))[0].h, 0);
  await page.getByRole("button", { name: /^Pay/ }).click();
  await until(async () => (await q("select count(*)::int n from bookings where attendee_name='Closes Window'"))[0].n === 2, "second try");
});

test("a forged success from the browser confirms nothing", async () => {
  const page = await visitor("forge");
  await fill(page, "Forger");
  await page.waitForURL(/\/booking\//);
  await page.getByRole("heading", { name: "Checking your payment." }).waitFor();
  assert.equal((await rowFor("Forger")).booking_status, "pending_payment");
});

test("browser dies after paying: the webhook alone confirms, even from 'authorized'", async () => {
  const page = await visitor("nothing");
  await fill(page, "Lost Signal");
  const b = await until(() => rowFor("Lost Signal").then((r) => r?.oid && r), "order");
  const p = pay(b.oid, "authorized");
  const bad = await webhook(BASE, "payment.captured", p, "payment", "evt_bad", "wrong_secret");
  assert.equal(bad.status, 401);
  assert.equal((await rowFor("Lost Signal")).booking_status, "pending_payment");
  assert.equal((await webhook(BASE, "payment.authorized", p)).status, 200);
  assert.equal((await rowFor("Lost Signal")).booking_status, "confirmed");
  assert.equal(p.status, "captured");
});

test("bad input, other sites and floods are refused", async () => {
  const post = (body, headers = {}) => fetch(BASE + "/api/bookings", { method: "POST", headers: { "content-type": "application/json", origin: BASE, "x-forwarded-for": "203.0.113.9", ...headers }, body: JSON.stringify(body) });
  const good = { event: "screening-007", seats: 1, name: "X", email: "x@example.com", phone: "9876543210" };
  assert.equal((await post(good, { origin: "https://evil.example" })).status, 403);
  assert.equal((await post({ ...good, email: "nope" })).status, 400);
  assert.equal((await post({ ...good, seats: 0 })).status, 400);
  assert.equal((await post({ ...good, seats: 1.5 })).status, 400);
  assert.equal((await post(good)).status, 409, "booking isn't open for 007");
  let last; for (let i = 0; i < 14; i++) last = await post(good);
  assert.equal(last.status, 429);
});

test("the admin is closed to visitors", async () => {
  const page = await visitor("pay");
  for (const path of ["/admin", "/admin/bookings", "/admin/events/new"]) { await page.goto(BASE + path); assert.match(page.url(), /\/admin\/login$/); }
  const r = await fetch(BASE + "/admin/bookings/export", { redirect: "manual" });
  assert.ok([307, 403].includes(r.status));
  assert.equal((await fetch(BASE + "/api/cron/housekeeping")).status, 401);
});

async function signIn(page, email, password) {
  await page.goto(BASE + "/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("an editor reaches the archive but no guest details", async () => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, "editor@example.com", "local-editor-pass");
  await page.waitForURL(/\/admin\/archive$/);
  await page.goto(BASE + "/admin/bookings");
  await page.waitForURL(/\/admin\/archive$/);
  assert.equal((await page.request.get(BASE + "/admin/bookings/export")).status(), 403);
});

test("the admin signs in, finds a booking and downloads the list", async () => {
  await signIn(admin, "admin@example.com", "wrong-password");
  await admin.getByText("don't match").waitFor();
  await signIn(admin, "admin@example.com", "local-admin-pass");
  await admin.getByRole("heading", { name: /Hello/ }).waitFor();
  await admin.goto(BASE + "/admin/bookings?q=meera");
  await admin.getByText("meeratest@example.com").waitFor();
  const csv = await (await admin.request.get(BASE + "/admin/bookings/export?status=confirmed")).text();
  assert.match(csv, /"Meera Test","meeratest@example.com"/);
  assert.ok(!csv.includes("Forger"));
});

test("the admin cancels a booking and refunds it once", async () => {
  await admin.goto(BASE + "/admin/bookings?q=meera");
  await admin.locator("tbody a").first().click();
  await admin.getByLabel("Why").fill("Guest asked");
  await admin.getByRole("button", { name: "Cancel the booking" }).click();
  await admin.getByRole("button", { name: "Refund ₹1,800" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Refund ₹1,800" }).click();
  await until(async () => (await rowFor("Meera Test")).payment_status === "refunded", "refund");
  assert.equal((await rowFor("Meera Test")).booking_status, "refunded");
  assert.equal(refunds.size, 1);
});

test("the admin makes a screening with a poster, publishes it, completes it and archives it", async () => {
  await admin.goto(BASE + "/admin/events/new");
  await admin.getByLabel("Film title").fill("Safety Last!");
  await admin.getByLabel("Director").fill("Fred C. Newmeyer and Sam Taylor");
  await admin.getByLabel("Release year").fill("1923");
  await admin.getByLabel("About the evening").fill("A man, a clock, a long way down.");
  await admin.getByLabel("Date", { exact: true }).fill("2027-04-10");
  await admin.getByRole("button", { name: "Save as a draft" }).click();
  await admin.getByText("Saved as a draft").waitFor();
  assert.equal((await fetch(BASE + "/events/screening-008")).status, 404);
  await admin.getByLabel("Upload the poster").setInputFiles("supabase/sample/poster-002.jpg");
  await admin.getByText("Replace the poster").waitFor();
  await admin.getByRole("button", { name: "Publish and open booking" }).click();
  await admin.getByText("Status changed.").waitFor();
  const live = await fetch(BASE + "/events/screening-008");
  assert.equal(live.status, 200);
  assert.match(await live.text(), /Safety Last!/);

  await admin.getByRole("button", { name: "Mark as completed" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Mark as completed" }).click();
  await admin.getByRole("link", { name: "Open its archive entry" }).click();
  await admin.getByRole("heading", { name: "Scrapbook" }).waitFor();
  assert.equal(await admin.getByLabel("Title").inputValue(), "Safety Last!");
  assert.ok((await admin.locator("ol > li").count()) >= 2, "poster and description carried over");

  await admin.getByLabel("Can people be recognised in these?").first().selectOption("pending");
  await admin.getByLabel("Upload pictures to use here").setInputFiles(["supabase/sample/photo-chairs.jpg", "supabase/sample/photo-chai.jpg"]);
  await until(async () => (await q("select count(*)::int n from media m join events e on e.id=m.event_id where e.screening_number=8 and media_type='photo'"))[0].n === 2, "photos");
  await admin.getByRole("button", { name: "+ Gallery" }).click();
  await admin.locator("button[aria-pressed]").nth(0).click();
  await admin.locator("button[aria-pressed]").nth(1).click();
  await admin.getByRole("button", { name: "+ Menu" }).click();
  await admin.getByLabel("Dish 1", { exact: true }).fill("Clockwork Orange");
  await admin.getByLabel("About dish 1").fill("Orange cake");
  await admin.getByRole("button", { name: "Move Menu up" }).click();
  await admin.getByRole("button", { name: "Save the layout" }).click();
  await admin.getByText("Saved.").waitFor();
  assert.deepEqual((await q("select block_type t from archive_blocks b join archives a on a.id=b.archive_id where a.slug='screening-008' order by sort_order")).map((r) => r.t), ["poster", "text", "menu", "gallery"]);
  assert.equal((await fetch(BASE + "/archive/screening-008")).status, 404);
  await admin.getByRole("button", { name: "Publish to the archive" }).click();
  await admin.getByText("It's in the archive.").waitFor();
  let html = await (await fetch(BASE + "/archive/screening-008")).text();
  assert.match(html, /Clockwork Orange/);
  assert.ok(!html.includes("Open photo"), "photos without permission stay hidden");

  const [{ id }] = await q("select id from events where screening_number=8");
  await admin.goto(`${BASE}/admin/media?event=${id}`);
  await until(async () => (await admin.getByLabel("Permission").count()) === 4, "filter and three cards");
  await admin.getByLabel("Permission").nth(1).selectOption("given");
  await admin.getByRole("button", { name: "Save", exact: true }).first().click();
  await admin.getByText("Saved.").waitFor();
  html = await (await fetch(BASE + "/archive/screening-008")).text();
  assert.equal(html.match(/aria-label="Open photo/g)?.length, 1);

  const [m] = await q("select m.storage_path p from media m join events e on e.id=m.event_id where e.screening_number=8 and consent='given'");
  await admin.getByLabel("Permission").nth(1).selectOption("withdrawn");
  await admin.getByRole("button", { name: "Save", exact: true }).first().click();
  await admin.getByText("Taken down.", { exact: false }).first().waitFor();
  assert.ok(!(await (await fetch(BASE + "/archive/screening-008")).text()).includes("Open photo"));
  assert.notEqual((await fetch(`http://127.0.0.1:54321/storage/v1/object/public/media/${m.p}`)).status, 200);
});

test("cancelling a screening emails and refunds everyone who paid", async () => {
  const before = emails.length;
  await admin.goto(BASE + "/admin/events");
  await admin.getByRole("link", { name: /006 Sherlock/ }).click();
  await admin.getByRole("button", { name: "Cancel the screening" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Cancel the screening" }).click();
  await admin.getByText("every paid guest has been emailed").waitFor();
  assert.equal(emails.length, before + 1);
  assert.match(emails.at(-1).subject, /Cancelled/);
  await admin.getByRole("button", { name: "Refund everyone" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Refund everyone" }).click();
  await until(async () => (await rowFor("Lost Signal")).booking_status === "refunded", "bulk refund");
  assert.match(await (await fetch(BASE + "/events/screening-006")).text(), /isn(&#x27;|')t happening/);
  assert.equal(orders.size >= 4, true);
});
