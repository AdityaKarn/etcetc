# etc. etc.

The website of etc. etc., a little film club in Bengaluru: upcoming screenings with paid booking, a scrapbook archive, and a private admin.

Next.js 16, Tailwind CSS 4, Supabase (database, login, storage), Razorpay (payments), Resend (email), hosted on Vercel.

## Going live

Do these in order. Each step works without the ones after it.

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com), in the Mumbai region.
2. Add the tables and rules: open **SQL Editor** and run the four files in `supabase/migrations`, in number order. Or, with the CLI: `npx supabase link` then `npx supabase db push`.
3. Under **Authentication > Sign In / Providers**, turn off **Allow new users to sign up**. Guests never need accounts.
4. Copy `.env.example` to `.env.local` and fill in the three Supabase values from **Project Settings > API Keys**.
5. Make your login. It prints a password to use once, then change at `/admin/account`:

   ```
   npm install
   npm run admin:create -- you@example.com "Your Name"
   ```

6. To see the site with sample screenings first, run `npm run seed:sample`. Use a separate Supabase project for that if you can, so the real one starts clean.

Supabase's free plan pauses a project after a week without activity and does not include automatic backups. Use the Pro plan before you take real bookings.

### 2. Vercel

1. Import this repository at [vercel.com/new](https://vercel.com/new).
2. Add every name in `.env.example` under **Settings > Environment Variables**. Set `NEXT_PUBLIC_SITE_URL` to your real address.
3. Leave `BOOKINGS_ENABLED` as `false` for now. The site works, and the booking form asks people to write to you.
4. Vercel's Hobby plan is for personal, non-commercial use. Selling tickets needs Pro.

### 3. Email

Verify your domain in Resend, then set `RESEND_API_KEY` and `EMAIL_FROM`.

### 4. Payments, in test mode

1. In Razorpay, stay in **Test Mode** and create API keys. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. Under payment capture settings, choose **automatic capture**.
3. Add a webhook to `https://your-domain/api/webhooks/razorpay` with these events: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, `refund.failed`. Make up a long secret and set it as `RAZORPAY_WEBHOOK_SECRET` too.
4. Set `BOOKINGS_ENABLED=true` on a **preview** deployment and go through the list below.

### 5. Check before switching to live keys

- [ ] Pay with a test card. You see a reference, the email arrives, and the seats go down.
- [ ] Pay with a card that fails. Nothing is booked and you can try again.
- [ ] Close the payment window. The seats come back.
- [ ] Pay, then close the browser tab at once. The booking is still confirmed within a minute.
- [ ] Set capacity to 1 and try to book from two phones together. Only one gets through.
- [ ] Cancel a booking in the admin and refund it. Razorpay shows the refund.
- [ ] Read `/fine-print`. Its refund and privacy wording is a draft for you to agree to.

Then swap in the live keys, add the webhook again in **Live Mode** with its own secret, clear `NEXT_PUBLIC_PREVIEW_NOTICE`, and redeploy.

## Running the club

- **New screening:** Admin > Screenings > New screening. It stays a draft until you publish it.
- **After the night:** six hours after it starts, a screening marks itself completed and a draft archive entry appears with the poster and details in place. You can also do it by hand.
- **Photographs:** each upload asks whether people can be recognised. Anything still waiting on permission stays off the public site. If someone asks for a photo to come down, set its Permission to "Someone said no" in Media. The public copy is deleted straight away; a resized copy can linger in Vercel's image cache for up to four hours.
- **Needs you:** the overview lists anything that needs a decision, such as a payment that arrived after the last seat went.
- **A second admin or an editor:** `npm run admin:create -- name@example.com "Name" editor`. Editors look after the archive and media, and never see guest details.

## How booking stays honest

- Seats are held inside a database transaction that locks the screening, so two people can't take the last seat.
- A booking is confirmed only after the server has checked the payment signature and Razorpay's own record, or received a signed webhook. Whichever comes first wins; the other changes nothing.
- A payment that arrives after its hold ran out is honoured if there's room. If not, it is flagged for a refund.
- Guests' details, payments and private addresses can't be read with the public key. Even an admin can't edit a booking directly, only through actions that check the rules and keep a record.

The rules live in `supabase/migrations`. The payment code is in `lib/bookings.ts`, `lib/razorpay.ts` and `app/api`.

## Tests

```
npm run typecheck
npm run lint
npm run test:db     # booking rules, races and access rules, against a local Supabase
npm run test:e2e    # the whole journey in a browser, with stand-ins for Razorpay and Resend
```

Both suites only ever talk to this machine. For `test:db`, start a local Supabase with Docker (`npx supabase init`, `npx supabase start`).

`test:e2e` also needs sample content, two logins and a running build. Point `.env.local` at the local Supabase and use these values, which match `tests/stand-ins.mjs`:

```
RAZORPAY_KEY_ID=rzp_test_local
RAZORPAY_KEY_SECRET=local_secret
RAZORPAY_WEBHOOK_SECRET=local_webhook_secret
RAZORPAY_API_BASE=http://127.0.0.1:4010/v1
RESEND_API_KEY=re_local
RESEND_API_BASE=http://127.0.0.1:4010/resend
EMAIL_FROM="etc. etc. <hello@example.com>"
BOOKINGS_ENABLED=true
```

```
npx playwright install chromium
npm run seed:sample
ADMIN_PASSWORD=local-admin-pass npm run admin:create -- admin@example.com "Test Admin"
ADMIN_PASSWORD=local-editor-pass npm run admin:create -- editor@example.com "Test Editor" editor
npm run build && npm start
```

## Sample content

The films in the sample set are real and out of copyright, but the screenings, menus, scores and stories are invented, and the photographs are drawings marked PLACEHOLDER. The posters were drawn for this project. Delete all of it before launch.

The link-preview font in `assets` is Archivo, under the SIL Open Font License (`assets/OFL.txt`).
