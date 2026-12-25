# Backend: booking, payments and the admin

The guest booking flow and the admin panel are built and connected to the
backend (November 2026): MariaDB/MySQL through Prisma, DOKU payments, email,
admin login, uploads to disk and cron. This file is the contract: data model,
statuses, endpoints, payments, notifications and access. The go-live
checklist is in DEPLOY.md §1. For the architecture, the code map and accounts, see
TECHNICAL-HANDOVER.md.

```
lib/booking/
  types.ts          the data model (the contract)
  api.ts            WRITES: calls the API.
  hooks.ts          READS: fetch + cache (SWR).
  seed.ts           first import of rooms, content and settings into the database.
  pricing.ts        price rules, shared with the server; the server is the authority.
  promo.ts          promo code rules and the discount. Same.
  occupancy.ts      night-aware availability rules. Same.
  notifications.ts  default EMAIL templates + variable rendering (no WhatsApp).
  email.ts          the HTML email design.
  payments.ts       payment method catalogue.
  format.ts         rupiah, dates, phone normalisation (+62), booking codes.
```

Screens:

| Route | Who | Component |
|---|---|---|
| `/[lang]/booking` | guest | `components/booking/BookingFlow.tsx` (4 steps) |
| `/[lang]/booking/[code]` | guest | `components/booking/OrderView.tsx` (pay / waiting / confirmed / rejected / expired / cancelled) |
| `/[lang]/booking/check` | guest | `components/booking/FindBooking.tsx` (code + email lookup) |
| `/admin/login` | owner | `components/admin/AdminLogin.tsx` |
| `/admin` → `/admin/bookings` | owner | `BookingsTable.tsx`: the first screen, no dashboard. Accept / reject on the row (`Decision.tsx`). |
| `/admin/bookings/[code]` | owner | `BookingDetail.tsx` |
| `/admin/calendar` | owner | `AdminCalendar.tsx` (every room by day; close dates by hand: click a free day or "Tutup tanggal") |
| `/admin/rooms` | owner | `RoomsEditor.tsx` (add and remove rooms; name, size, bedrooms, features, description, photos, rates, rules) |
| `/admin/promos` | owner | `PromosEditor.tsx` (promo codes: add, edit, switch off, delete) |
| `/admin/content` | owner | `ContentEditor.tsx` (CMS: add, edit, hide, order and delete items; text ID/EN, photo upload; the home photograph) |

Every admin screen that holds records works the same way: a list with
**Ubah** and **Hapus** on each row, **Tambah** at the top right, and the form in
a panel along the right edge (`Sheet` in `components/admin/ui.tsx`) with its
own Simpan. Deletes always ask first (`ConfirmDelete`).
| `/admin/settings` | owner | `SettingsEditor.tsx` (payment methods, hold time, email templates, policy) |

The header's check-in/check-out fields (`components/BookingBar.tsx`) read the
same availability.

---

## 1. Data model

See `lib/booking/types.ts`. Rules that matter:

- **Dates are calendar days** (`yyyy-mm-dd`, property time zone Asia/Jakarta),
  not timestamps. `checkIn` is the first night; `checkOut` is the departure
  morning and is **not** a night.
- **Money is integer rupiah.** No floats.
- A booking holds **one or more units** (`units: UnitId[]`) — groups book the
  villa and a cabin together.
- `quote` stores the price **night by night** at the moment of booking, so a
  later rate change never alters an existing booking. With a promo code it
  also stores `subtotal`, `discount` and the `promo` as applied, and `total`
  is what the guest pays; editing or deleting the promo later changes nothing
  on bookings that used it.

Suggested tables: `bookings`, `booking_units`, `booking_nights` (unit, date,
booking_id — a unique index on `(unit, date)` for holding statuses is the
simplest double-booking guard), `payments`, `notifications`, `booking_events`,
`blocks`, `rooms`, `rates`, `seasons`, `promos`, `settings`, `content_items`,
`content_photos`, `admins`.

- **Rooms are data.** `UnitId` is a string: the three launch rooms keep
  `mainVilla`, `familyCabin`, `singleCabin`; a room added in the admin gets a
  generated id. A removed room is `archived`, never deleted, so old bookings
  still name it.

### Status machine

**A person first, then money** (changed 25 Dec 2026; it was "money first").
A website booking is a request; the guest pays only after an admin accepts
it, and the payment confirms it.

```
             ┌──────── expired    (no answer in 24 h)
requested ───┼──────── rejected   (admin; nothing paid, no refund)
             ├──────── cancelled  (guest/admin)
             └─► pending ─┬──────── expired    (payment window ran out)
          (admin accepts: │──────── cancelled  (guest/admin, unpaid)
           nights claimed,└─► confirmed ──► checked_in ──► completed
           guest picks how (paid)     └────► cancelled (admin; refund outside)
```

- `requested` is the admin's turn: the list opens on it ("Perlu disetujui")
  and the admins get an email alert when it is made. It holds **no nights**:
  two requests for the same dates may both wait, and the second one to be
  accepted is refused with `unavailable` (409). A new request is still
  refused if its nights are already held.
- **Abuse limits** (a request costs nothing to send). One guest (same email
  or phone) may have `MAX_OPEN_REQUESTS` (2) waiting, else `too_many`; 3
  website bookings per guest email per hour (429 `too_many`), on top of the
  per-address limit; one admin alert per guest email per 10 minutes.
  Website dates: check-in from today (Jakarta), at most `MAX_DAYS_AHEAD`
  (365) ahead and `MAX_NIGHTS` (30) long; guests within the rooms'
  `maxGuests` when every room states one. The admin's own bookings skip these.
- A request does **not** use a promo's quota; Terima checks it again and, if
  it is now over, keeps the guest's price and writes "Kuota promo
  terlampaui" in the history. Terima is refused (400) once the arrival day
  has passed.
- **Double payment.** Money from DOKU for a booking already paid another
  way (by hand, or on another of its charges) is acknowledged, flagged
  `refundOwed`, written in the history and emailed to every admin, once per
  charge. "Sudah dibayar manual" warns while a DOKU Checkout link (which
  cannot be closed) is still open.
- It lapses after `REQUEST_HOURS` (24, lib/server/bookings.ts), stored in
  `payment.expiresAt` until accepted.
- **Terima** (`POST .../confirm`) on a request: claims the nights, resets
  `payment.expiresAt` to `settings.holdMinutes` from now and emails
  `awaiting_payment`. No charge is opened yet: the guest picks how to pay on
  the order page, which opens it (if DOKU refuses, the booking stays `pending`
  and the guest picks again). Until then `payment.method` is `""` in the
  database, `null` in the API. A request from before 25 Dec 2026 already has
  a method, so Terima opens its charge.
- The payment webhook (or "Saya sudah bayar") moves `pending` straight to
  `confirmed` and emails `confirmed`.
- **Clashing requests.** When a booking is confirmed (webhook, "Saya sudah
  bayar", "Sudah dibayar manual", or Terima on an old `paid` one), every
  other `requested` booking for any of its rooms on overlapping nights is
  rejected in the same transaction (`rejectClashingRequests`, reason
  `CLASH_REASON`, by `system`) and emailed `rejected`. Not on accept: if the
  accepted guest never pays, the others can still be accepted. The admin sees
  clashes before deciding (`clashesOf` in occupancy.ts): a tag in the list
  and a banner on the booking.
- `pending`, `paid`, `confirmed`, `checked_in`, `completed` **occupy** their
  nights. `requested`, `rejected`, `cancelled`, `expired` do not.
- The expire job and every read treat `requested`/`pending` with
  `expiresAt <= now` as expired (`effectiveStatus` in occupancy.ts).
- A booking the admin enters by hand is `pending` (nights held) or, if
  already paid, `confirmed`; "Sudah dibayar manual" confirms a pending one.
- `paid` (paid, waiting for the admin) is the old flow, kept only for
  bookings made before the change: Terima confirms it, Tolak owes a refund.

---

## 2. Endpoints

One endpoint per function in `api.ts` / hook in `hooks.ts`. Same arguments,
same return shapes.

### Guest (public)

| Function | Endpoint | Server must |
|---|---|---|
| `useOccupancy`, `useRates`, `useRooms` | `GET /api/availability?from&to`, `GET /api/rooms` | Return taken nights per unit (every booking that still holds them), public rates, and the rooms as edited in the admin. Cache briefly. |
| `checkPromo`, `usePromo` | `POST /api/promos/check`, `GET /api/promos/:code` | The checkout's "Pakai" button. Look the code up (case-insensitive), check it is active, inside its dates (the booking date), under its quota, long enough (`minNights`) and for the chosen rooms; answer with the discounted quote. **Rate-limit**: codes can be guessed. Never list codes. |
| `createBooking` | `POST /api/bookings` | Validate input (name, email, +62 mobile). If `promoCode` is sent, **check it again and compute the discount on the server**, counting uses inside the same transaction (a code with quota 1 must not be used twice). | **Re-check availability inside a transaction / with the unique night index.** **Compute the price on the server** from its own rates — never trust a total from the browser. Enforce `bookable` and `minNights`. No payment method and no charge yet (see Terima, §1). Email `requested`. Return the booking + a signed access token. Rate-limit by IP. |
| `getBooking` / `useBooking` | `GET /api/bookings/:code?t=token` | Only with a valid token (see §5). |
| `findBooking` | `POST /api/bookings/lookup {code, email}` | Both must match. Rate-limit. Respond the same way whether or not the code exists. |
| `checkPayment` | `POST /api/bookings/:code/check-payment` | Ask the gateway for the charge status (the webhook is still the source of truth). |
| (order page) | `GET /api/bookings/:code/invoice?t=` | The paid invoice PDF (same as the `confirmed` email attachment), with the order-page token; 404 unless paid. |
| `changePaymentMethod` | `POST /api/bookings/:code/payment-method` | First pick (after the admin accepts): opens the charge. Later: cancel the old charge, create a new one. Keeps the original `expiresAt`. |
| `cancelBooking` (guest) | `POST /api/bookings/:code/cancel` | Only while `pending` (after paying, the guest asks the property). Release nights, email `cancelled`. |
| — | `POST /api/webhooks/payment` | **Verify the gateway signature / callback token.** Idempotent (the same event can arrive twice). On paid: `pending` → `confirmed` (the admin accepted before), `paidAt`, email `confirmed`. On expired/failed: `expired`, email `expired`. `simulateGateway()` in api.ts is the prototype stand-in for this — delete it. |

### Admin (authenticated, see §6)

| Function | Endpoint |
|---|---|
| `useBookings` | `GET /api/admin/bookings?group&unit&q` (paginate; groups: review, unpaid, confirmed, done, closed) |
| `confirmBooking` | `POST /api/admin/bookings/:code/confirm` — "Terima": from `requested` accepts (nights, `awaiting_payment`; 409 `unavailable` if taken); from `paid` (old flow) confirms |
| `rejectBooking` | `POST /api/admin/bookings/:code/reject {reason}` — only from `paid`; releases nights; emails `rejected`; **flags a refund** |
| `setBookingStatus` | `PATCH /api/admin/bookings/:code/status` (check-in only from the arrival day; check-out) |
| `markPaidManually` | `POST /api/admin/bookings/:code/mark-paid` (transfer/cash; pays **and** confirms) |
| `cancelBooking` (admin) | `POST /api/admin/bookings/:code/cancel` |
| `resendNotification` | `POST /api/admin/bookings/:code/notify {template}` |
| `saveInternalNote` | `PATCH /api/admin/bookings/:code {internalNote}` |
| `updateBooking` | `PATCH /api/admin/bookings/:code {guest, guests, notes}` — corrects the guest only; dates, rooms and price are not editable (cancel and book again) |
| `deleteBooking` | `DELETE /api/admin/bookings/:code` — only `cancelled`, `expired`, `rejected`; soft delete, keep what tax records need |
| `createBooking` (source `admin`) | `POST /api/admin/bookings` — email optional; `paid: true` creates it confirmed |
| `createBlock` / `updateBlock` / `deleteBlock` | `POST /api/admin/blocks`, `PUT /api/admin/blocks/:id`, `DELETE /api/admin/blocks/:id` (refuse overlaps with bookings or other blocks) |
| `createPromo` / `savePromo` / `deletePromo` | `POST /api/admin/promos`, `PUT /api/admin/promos/:id`, `DELETE /api/admin/promos/:id` — code 3 to 20 of A-Z, 0-9, `-`, unique; percent 1 to 100 |
| `createRoom` | `POST /api/admin/rooms` — starts empty and `bookable: false` |
| `archiveRoom` | `DELETE /api/admin/rooms/:unit` — refuse while a holding booking has nights still to come; otherwise archive, take off sale, drop its blocks |
| `saveRoom` | `PUT /api/admin/rooms/:unit` — then revalidate the room pages (§7) |
| `saveRate` | `PUT /api/admin/rates/:unit` |
| `saveMedia` | `PUT /api/admin/media/:id` (alt text ID/EN) |
| `putUpload` (uploads.ts) | `POST /api/admin/uploads` (multipart) → URL |
| `saveSettings` | `PUT /api/admin/settings` |
| `saveContent` | `PUT /api/admin/content/:section` — then revalidate the public pages (§7) |
| `adminLogin` / `adminLogout` | your auth provider |

Log every admin write to `booking_events` with the admin's id (the History
card in the booking detail already renders these).

---

### Promo codes

Rules in `lib/booking/promo.ts`:

- **percent** (`value` 1 to 100, optional `maxDiscount` cap, rounded down to
  whole rupiah) or **amount** (`value` rupiah, never more than the stay).
- Limited by the days the code can be used (`validFrom` / `validTo`, the
  booking date, not the stay), `minNights`, `units` (empty = every room; in a
  group booking only the listed rooms are discounted) and `quota`.
- A use counts while the booking holds its nights (`HOLDING`); a cancelled,
  rejected or expired booking gives its use back.
- The admin booking manual can take a code too.
- The two codes seeded as examples (`CONTOH10`, `CABIN200`) are demo data.

## 3. Payments

Built for an Indonesian gateway (Xendit or Midtrans); the method list in
`payments.ts` matches what both offer: QRIS, virtual accounts (BCA, BNI, BRI,
Mandiri), e-wallets (GoPay, OVO, DANA, ShopeePay), cards. `manual` is
admin-only (transfer/cash marked paid by hand).

- When the guest picks a method: open a charge for `quote.total`, expiring at `expiresAt`.
  Store what the guest pays *with* in `payment.reference`:
  VA → the VA number; QRIS → the QR string (render a real QR, replacing
  `components/booking/DemoQR.tsx`); e-wallet → the deeplink/checkout URL;
  card → the hosted checkout URL (never take card details on this site).
- The order page polls nothing: refresh the booking when the webhook lands
  (SSE/websocket, or poll `GET /api/bookings/:code` every ~5 s while
  `pending`).
- Methods switched off in admin settings must also be off at the gateway.
- Refunds are outside this flow for now (admin cancels; money handled at the
  gateway dashboard).

---

## 4. Notifications (email only)

By the owner's decision every automatic message is an **email**. Automatic
WhatsApp needs the paid WhatsApp Business Platform and is out of scope.

Templates, variables and rendering are in `notifications.ts`; the owner edits
them in **Admin → Pengaturan → Email otomatis** (ID and EN, per template).

The email itself is designed in `email.ts`: `bookingEmail({ booking, template,
settings, locale, origin })` returns `{ subject, html, text }`. The owner's text
sits inside a fixed layout (logo, status line, headline, a payment box while
unpaid, the booking summary with the total marked "Termasuk pajak", one or two
buttons, footer with address, WhatsApp and Instagram). It is email-client safe
(tables, inline styles, system fonts, PNG logo at
`/brand/suka-village-logo-green-email.png`) and has no browser code, so the
server can call it as is. Send `html` with `text` as the plain-text part;
`origin` is the production `SITE_URL`. The admin and the order page preview
exactly this HTML (`MessagePreview.tsx`).

| Template | Trigger |
|---|---|
| `awaiting_payment` | admin accepts a request (or books unpaid by hand): link to pick a payment method and pay |
| `requested` | website booking made: "received, reviewing, nothing to pay yet" |
| `payment_received` | old flow only (paid before the admin accepted); hidden from the admin's template lists |
| `confirmed` | payment arrives (DOKU, "Saya sudah bayar", or the admin marks it paid; also Terima on an old-flow `paid` booking): "payment received, booking confirmed", paid invoice PDF attached |
| `rejected` | admin rejects, or a clashing booking was paid (carries `{alasan}`; nothing was paid, so no refund is promised) |
| `expired` | hold job or gateway expiry |
| `cancelled` | guest or admin cancels |
| `reminder` | daily job, the day before `checkIn`, for `confirmed` bookings |

- Send in the **booking's language** (`booking.locale`).
- Any transactional provider (Resend, Postmark, SES); sender address is in
  settings; verify the domain (SPF/DKIM).
- Record every send in `notifications` with the provider's real status
  (`sent` / `failed`); the admin shows it.
- Booking confirmation for the guest: the order page (`/[lang]/booking/SV-…`)
  plus the `confirmed` email (MoM 26 Oct 2026).
- The guest's WhatsApp number is still collected, as a contact. The booking
  page has a **"Chat tamu di WhatsApp"** button: a plain `wa.me` link with a
  pre-filled message that the admin sends from their own WhatsApp. No API, no
  cost, nothing to build.

---

## 5. Order page access

The guest has no account. The order page must not be readable by anyone who
guesses a code:

- Links in the emails carry a signed token: `/[lang]/booking/SV-XXXXXX?t=…`
  (HMAC of code + expiry, or a random token stored on the booking).
- Without a token, the page asks for the email (the existing
  `/[lang]/booking/check` flow).
- The page is already `noindex`.

---

## 6. Admin access

- Real authentication (Auth.js, Clerk, Supabase Auth, …). Owner + staff
  accounts; consider roles (owner: everything; staff: bookings and calendar
  only).
- Protect **every** `/api/admin/*` route on the server, and `/admin/*` pages
  in `proxy.ts` or the admin layout. The client guard in `AdminShell.tsx` is
  only for the interface.
- `/admin` is excluded from the locale redirect in `proxy.ts` and is
  `noindex`.

---

## 7. CMS → public site

The public pages currently read content from `content/site.ts` and
`content/dict.ts`. The booking flow and the admin already read rooms from the
store (`useRooms`), so a room renamed in the admin shows under its new name
in the flow. To make every admin edit go live:

1. Import the initial data once: `seedRooms()` and `seedContent()` in
   `seed.ts` already map the rooms and every section (home, facilities,
   experiences, events, explore) from the code into the store's shape.
2. Make the pages read rooms and content from the database (server
   components; keep them statically generated) and tag the fetches.
3. `saveRoom` / `saveContent` revalidate the affected pages
   (`revalidateTag` / `revalidatePath`) so changes appear without a deploy.
4. `visible: false` hides an item (the Shop starts hidden until the owner
   confirms it exists). Items can also be added, removed and reordered; the
   order in the admin is the order on the page.
5. The home page is one photograph: the `home` section is the first photo of
   its first item, nothing else.

Rooms can be added and removed in the admin, and the booking flow, the
calendar and the admin already follow (they read `useRooms`). The public
`/[lang]/rooms` and `/[lang]/rooms/[slug]` pages still read the three rooms
from `content/site.ts`; step 2 above is what makes a new room get its own
page and its row on the Rooms page. Until then, in the prototype, a room
added in the admin can be booked but has no public page.

### Uploads

`components/admin/PhotoManager.tsx` is the whole photo UI (drop or choose
files, order, cover, remove, describe). In the prototype `uploads.ts` shrinks
each file to 1800px JPEG in the browser and stores it in IndexedDB, referenced
as `upload:<id>`; `components/StorePhoto.tsx` renders either kind.

In production: `putUpload` posts the file to object storage (S3, R2, Supabase
Storage) and returns a real URL, resizing on the server or via an image CDN;
`StorePhoto` then becomes plain `next/image` (add the storage host to
`images.remotePatterns`). Keep the alt text ID/EN per photo (`media`): the
dialog asks for it and flags photos without one.

---

## 8. Airbnb, Booking.com and the manual calendar

**No automatic sync**, by the owner's decision ("yang penting bisa booking
dulu"); the iCal screen has been removed. Instead the owner asked for a
**manual calendar**: when a room is sold on another platform, is being
repaired, or the owner is using it, marketing closes those dates by hand in
**Admin → Kalender** (click a free day, or "Tutup tanggal" for a range), and
the website stops offering them. Closed dates are `blocks`; "Buka kembali"
opens them again.

A stay agreed on WhatsApp or by phone is entered as a booking instead
(**Admin → Booking → Booking manual**, `createBooking` with source `admin`),
so the guest is on record.

Double booking *within* the website is prevented by the system (night index +
the payment hold). Between the website and another platform it is prevented
only by someone closing the dates in time; that is the cost of having no sync.
If this changes, iCal import/export or a channel manager attaches at
`createBlock` and `createBooking`; nothing else needs to move.

---

## 9. Privacy (UU PDP)

The flow collects name, email and a WhatsApp number only — keep it that way.
Publish a privacy policy and terms (the payment step already links to them in
copy), use the data only for the booking, set a retention period, and let
guests ask for deletion.
