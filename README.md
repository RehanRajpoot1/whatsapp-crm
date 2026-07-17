# BookingBuddy — WhatsApp Appointment Reminders for Salons & Clinics

MVP: appointment booking + automated WhatsApp reminders (24h + 1h before) to cut no-shows
for small service businesses. Built with Next.js, PostgreSQL/Prisma, BullMQ, and Meta's
WhatsApp Cloud API.

## Stack

- **Frontend + API:** Next.js 16 (App Router, TypeScript, Tailwind)
- **Database:** PostgreSQL via Prisma ORM
- **Auth:** NextAuth v5 (email/password)
- **Background jobs:** BullMQ + Redis (sends reminders on schedule)
- **Messaging:** Meta WhatsApp Cloud API

## Local setup

### 1. Install dependencies
```bash
npm install
```

### 2. Database
You already run Minikube on Kali — easiest is a local Postgres container:
```bash
docker run --name bookingbuddy-db -e POSTGRES_PASSWORD=password -e POSTGRES_DB=whatsapp_crm -p 5432:5432 -d postgres:16
```

Copy `.env.example` to `.env` and fill in `DATABASE_URL` to match.

### 3. Redis (for reminder worker)
```bash
docker run --name bookingbuddy-redis -p 6379:6379 -d redis:7
```

### 4. Generate Prisma client & run migrations
```bash
npx prisma generate
npx prisma migrate dev --name init
```

### 5. WhatsApp Cloud API setup (Meta for Developers)
1. Create an app at https://developers.facebook.com/apps -> add the **WhatsApp** product.
2. Under **API Setup**, note your **Phone Number ID** — use Meta's free test number to
   start, no business verification needed for development.
3. Generate a permanent access token: System Users -> create one -> generate token with
   `whatsapp_business_messaging` + `whatsapp_business_management` scopes.
4. Under **Configuration**, set the webhook URL to
   `https://<your-deployed-url>/api/webhooks/whatsapp` and the verify token to whatever
   you put in `WHATSAPP_WEBHOOK_VERIFY_TOKEN`. (For local dev, use `ngrok` to expose
   `localhost:3000`.)
5. Create and submit for approval a message template named `appointment_reminder`
   (category: **Utility**) with body:
   `Hi {{1}}, this is a reminder for your {{2}} appointment at {{3}} on {{4}}. Reply CONFIRM to confirm or CANCEL to cancel.`
   Templates usually get approved within a few hours to a day.
6. Fill in all `WHATSAPP_*` values in `.env`.

### 6. Run the app
```bash
npm run dev          # Next.js app on localhost:3000
npm run worker        # in a second terminal — sends scheduled reminders
```

Visit `localhost:3000`, sign up, add a client with a real WhatsApp-enabled phone number
(E.164 format, e.g. `+923001234567`), book an appointment ~25 hours out, and watch the
worker log pick it up.

## Project structure

```
app/
  api/
    auth/[...nextauth]/   NextAuth handler
    register/             Sign-up endpoint
    clients/               Client CRUD
    appointments/           Appointment CRUD
    webhooks/whatsapp/      Meta webhook (verification + incoming messages/status)
  dashboard/               Protected app pages (overview, clients, appointments)
  login/ register/          Public auth pages
lib/
  prisma.ts                Prisma client singleton
  auth.ts                  NextAuth config
  whatsapp.ts               WhatsApp Cloud API wrapper (text + template messages)
worker/
  reminder-worker.ts        BullMQ worker: scans + sends 24h/1h reminders
prisma/
  schema.prisma             Data model
```

## What's deliberately left out of the MVP (add later as needed)

- **Multi-location / multi-staff-calendar view** — schema already supports a `Staff`
  model per appointment, just no calendar UI yet.
- **Payment collection** — add Stripe/local gateway once you have paying users.
- **Multi-tenant WhatsApp numbers** — MVP assumes one WhatsApp number per deployment.
  For a true multi-tenant SaaS (many businesses sharing your app, each with their own
  number), you'll want a `BusinessNumber` table mapping `phone_number_id` -> `userId`,
  and update the webhook handler to look up the right business per incoming message.
- **Timezone handling per business** — `timezone` field exists on `User` but isn't yet
  wired into the reminder scheduling logic (currently assumes server timezone).

## Path to an AppSumo launch

1. **Multi-tenancy first.** AppSumo buyers each need their own isolated account on
   *your* infrastructure — the current single-WhatsApp-number assumption needs fixing
   before this can serve multiple paying businesses (see note above).
2. **Stripe/LTD code redemption flow.** AppSumo issues you "deal codes"; buyers redeem
   them on your site for lifetime access — you'll build a simple redemption page and an
   admin view to track codes.
3. **Business verification for WhatsApp.** Move from the free test number to a verified
   WhatsApp Business number so customers can send reminders from their own business
   name/number — required for production use with real customers.
4. **Onboarding polish.** AppSumo reviewers and early buyers judge fast — a clean
   first-run experience (guided setup, sample data, tooltips) matters a lot for reviews.
5. **Pricing tiers.** Typical AppSumo LTD structure: Tier 1 (e.g. 1 staff, 100
   appointments/mo), Tier 2, Tier 3 — gate by appointment volume or staff count using
   fields already in the schema.

## Known limitation in this sandbox

`prisma generate` couldn't run here because this environment's network is restricted
to a small allowlist that doesn't include Prisma's binary CDN — this is a sandbox
restriction, not a bug in the code. Running `npm install && npx prisma generate` on
your own machine (or in CI/production) will work normally.
