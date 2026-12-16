# Rangat Biryani — Website

> “Agar rangat nahi, toh biryani nahi.”

Single-page storefront for **Rangat Biryani**, a home kitchen in Uttam Nagar, New Delhi serving authentic chicken dum biryani. Static site — no build step, no dependencies, no server. Open `index.html` and it runs.

---

## What's in it

- **Hero carousel** — brand slide plus clickable banners (The Dastarkhwan, 25% first order up to ₹75, free 2 km delivery, ₹250 off bulk)
- **Why-order-direct section** — side-by-side app vs direct bill showing the real saving
- **Full menu** in eight filterable sections, rendered from a single data file
- **Cart** with quantity steppers, persisted in `localStorage`
- **WhatsApp checkout** — builds a pre-filled order message and opens a chat
- **Live kitchen status** — reads IST time and shows open (6–11 PM) / closed (Tuesdays off)
- Fully responsive, keyboard accessible, honours `prefers-reduced-motion`

---

## Business information

| | |
|---|---|
| **Address** | E-Block, Mansaram Park, Uttam Nagar, New Delhi 110059 |
| **Phone / WhatsApp** | +91 98705 43242 |
| **Hours** | 6:00 PM – 11:00 PM (advance orders ₹649+ with 2 hrs notice) |
| **Closed** | Tuesdays |
| **Free delivery** | Within 2 km |
| **Prep time** | Fresh dum, approx. 1 hour |
| **Zomato rating** | 4.3 ★ |

---

## Customer accounts & checkout

The site has a full account layer. Everything runs client-side in `localStorage` — there is no server, no database and no real authentication. It is honest demo infrastructure for a small kitchen taking orders over WhatsApp, not a secure login. Anyone with access to the device can read the data. Do not treat the password field as protection.

**Accounts** — sign up with name, mobile and a password. Profile tab edits name, email and password. Data lives under `rangat_accounts_v1`, active session under `rangat_session_v1`.

**Addresses** — save several, mark one default, remove any. Each carries a distance from the kitchen so delivery cost is known before checkout.

**Orders** — every placed order is stored on the account with its full breakdown (items, discount, delivery partner, total) and shown in the Orders tab.

Orders carry a `status`. An order is `pending` until its WhatsApp message is actually sent, at which point it becomes `sent`. Pending orders are drafts and offer three actions: **Complete order** (reopens checkout at the confirmation step), **Edit items** (returns the items to the cart, opens the drawer, and discards the draft so there is never a duplicate), and **Remove** (two-tap confirm). Sent orders are a record of a real transaction — they cannot be edited or removed.

Discarding a draft that consumed the one-time 25% offer frees the offer again.

### Offers

| Code | Discount | Rule |
|---|---|---|
| `FIRST25` | 25% | First order only, minimum ₹199, up to ₹75, combos not counted, once per account |
| `BULK250` | Flat ₹250 | Minimum order ₹1,500 |

Rules live in `RangatStore.offerRules()` in `assets/js/store.js`. `eligibleOffer()` picks whichever qualifying rule is worth the most to the customer — so a ₹1,500 first order takes the flat ₹250 over the capped 25%. There is no standing repeat discount from 17 Dec 2026: direct prices are already reduced. Offers do not stack. Once an order using `FIRST25` is placed the account's `firstOfferUsed` flag is set and the 25% never returns.

### Savings vs delivery apps

Checkout and the offers section show what the same order would cost through an aggregator. The comparison is an **estimate the kitchen owns**, not a published figure, and is labelled as such wherever it appears. Two constants in `store.js` control it:

```js
APP_MARKUP: 0.20,   // typical menu markup on aggregator listings
APP_FEES: 15        // platform + handling added at their checkout
```

Change those numbers if the assumption stops holding. The static examples in the Why-order-direct block in `index.html` are hand-written and need updating alongside them.

### Delivery pricing

Distance is measured from the kitchen coordinates in `store.js` (`KITCHEN`). The customer either taps **Detect my location** (browser geolocation, haversine distance) or picks their area from a list of estimated distances — the fallback matters, since most people decline the location prompt.

| Distance | Partner | Fare |
|---|---|---|
| Up to 2 km | Our own rider | Free |
| 2–5 km | Rapido | ₹35 + ₹9/km beyond 2 km |
| 5–12 km | Porter | ₹65 + ₹12/km beyond 5 km |
| Beyond 12 km | — | Out of range, call the kitchen |

Edit the `BANDS` array in `store.js` when partner pricing changes. The customer pays the delivery charge in full on out-of-radius orders; it is shown as a separate line before they place the order.

Checkout runs in four steps — address, offer, review, confirm — and the running total (subtotal, discount, delivery, payable) sits at the bottom of every step. The **review** step is editable: every line has a quantity stepper, the full Add-Ons list sits below it, and a "Back to the full menu" button closes the overlay and scrolls to the menu with the cart preserved. Emptying the cart from that step closes checkout. The final order opens a pre-filled WhatsApp message.

---

## Typography

One typeface: **Montserrat** (Google Fonts, weights 300–900 plus italics). The scale lives as custom properties at the top of `assets/css/styles.css` — change a token there and it propagates.

| Token | Size | Weight | Line height | Tracking | Used for |
|---|---|---|---|---|---|
| `--fs-display` | clamp(40–84px) | 800 | 1.02 | −0.035em | hero headline, watermark |
| `--fs-h1` | clamp(32–56px) | 800 | 1.06 | −0.03em | section headings |
| `--fs-h2` | clamp(26–42px) | 600 | 1.12 | −0.025em | pull-quotes, review quote |
| `--fs-h3` | 22px | 700 | 1.22 | −0.015em | drawer and modal titles |
| `--fs-h4` | 17px | 700 | 1.30 | −0.01em | card and pillar titles |
| `--fs-lead` | clamp(15.5–17.5px) | 400 | 1.62 | — | intro paragraphs |
| `--fs-body` | 14.5px | 400 | 1.62 | −0.002em | body copy (page default) |
| `--fs-sm` | 13px | 400 | 1.55 | — | descriptions, meta |
| `--fs-xs` | 11.5px | 500 | 1.50 | — | fine print |
| `--fs-num` | 22px | 800 | 1.0 | −0.02em | prices and totals |
| overline | 10–11px | 600 | — | 0.2em, uppercase | eyebrow labels |

Montserrat is geometric, so tracking goes negative as size climbs and body sizes carry slightly more leading than the previous serif did. Numerals moved off a condensed display face, so they are set ~15% smaller than before at the same optical weight.

The variables `--serif` and `--display` remain in the stylesheet as aliases of `--sans` so existing rules resolve — there is only one family now.

---

## Menu order

Sections render in the order they appear in the `sections` array in `assets/js/menu-data.js`:

1. From the Degchi
2. From the Curry Pot
3. Egg Specials
4. Starters
5. Maggi Mehfil
6. Rice & Roti

Add-ons are deliberately **not** a browse category — the full list appears as a titled **Add-Ons** list in the cart drawer and again on the checkout review step. One renderer shape in both places: thumbnail, name, optional note, price, then Add or a quantity stepper. To reorder, move a section object in that array and move its matching tab button in `index.html` (the `data-cat` value must match the section `id`).

---

## Project structure

```
.
├── index.html              # the whole page — markup only
├── assets/
│   ├── css/
│   │   └── styles.css      # all styling, design tokens at the top
│   ├── js/
│   │   ├── menu-data.js    # menu content — edit prices and items HERE
│   │   ├── store.js        # accounts, addresses, orders, offers, delivery pricing
│   │   ├── app.js          # menu rendering, cart, hours
│   │   ├── account.js      # sign-in modal and account panel
│   │   └── checkout.js     # four-step checkout
│   └── img/                # logo, dish photography, avatars
├── README.md
├── LICENSE
└── .gitignore
```

---

## Editing the menu

Everything a non-developer needs is in **`assets/js/menu-data.js`**. Each item looks like this:

```js
{
  id: "solo-rangat",              // unique, never reuse
  name: "Solo Rangat",
  price: 179,                     // number only, no ₹
  serves: "Serves 1",
  veg: false,                     // true = green marker, false = red
  tag: "Most Popular",            // optional ribbon; omit for none
  desc: "300gm chicken dum biryani with 2 tender pieces…",
  img: "assets/img/solo-rangat.jpg"
}
```

**To change a price** — edit the `price` number. That's it; the cart and WhatsApp message update automatically.

**To add an item** — copy an existing block inside the right section's `items` array, give it a new `id`, and point `img` at a photo in `assets/img/`. If a photo isn't ready yet, use `icon:` instead with one of `noodles`, `cheese`, `kebab`, `curry`, `rice`, `omelette` to get a drawn brand-coloured placeholder.

**To add a whole section** — add an object to `sections`, then add a matching tab button in `index.html` with `data-cat` set to the section's `id`.

**Recognised `tag` values** (they colour the ribbon): `Most Popular`, `Family Size`, `Bulk Order`, `Chef Special`, `Must Try`.

---

## Changing contact details

Three places:

1. `assets/js/app.js` — the `PHONE` constant at the top (digits only, with country code: `919870543242`)
2. `index.html` — the `tel:` and `wa.me` links, the Find Us facts block, and the footer
3. `README.md` — this table, so it stays honest

---

## Colours

Taken from the logo. Defined once as CSS custom properties at the top of `assets/css/styles.css`:

| Token | Value | Used for |
|---|---|---|
| `--red` | `#E8153A` | Crown crimson — CTAs, ribbons, accents |
| `--saffron` | `#F0A322` | Wordmark gold — headings, prices, rules |
| `--copper` | `#C4711A` | Bulk-order ribbon, spice motifs |
| `--ink` | `#0B0908` | Page base |
| `--cream` | `#FCF6EA` | Body text |

---

## Running locally

Any static server works. Or just double-click `index.html`.

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

---

## Publishing on GitHub Pages

1. Create a new repository on GitHub (e.g. `rangat-biryani`).
2. Push this folder:

   ```bash
   git init
   git add .
   git commit -m "Rangat Biryani website"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/rangat-biryani.git
   git push -u origin main
   ```

3. In the repository, go to **Settings → Pages**.
4. Under *Build and deployment*, set **Source** to `Deploy from a branch`, **Branch** to `main` and folder to `/ (root)`. Save.
5. Wait about a minute. The site goes live at `https://YOUR-USERNAME.github.io/rangat-biryani/`.

### Using a custom domain

Add a file named `CNAME` at the repository root containing just your domain (e.g. `rangatbiryani.in`), then point an `A` record at GitHub's Pages IPs or a `CNAME` record at `YOUR-USERNAME.github.io`. Enable *Enforce HTTPS* in Settings → Pages once the certificate is issued.

---

## Notes

- Zomato, Swiggy and Ownly buttons currently point at `#`. Replace the `href` values in `index.html` (Find Us section and footer) once the listing URLs are live.
- Every menu item now has real photography in `assets/img/`. The drawn SVG fallback still exists in `app.js` for any future item added without a photo.
- The cart is stored per-browser in `localStorage` under `rangat_cart_v4`. There is no backend; orders go out over WhatsApp.

---

## License

Code is MIT licensed — see [LICENSE](LICENSE).

The Rangat Biryani name, logo, menu copy and photography are property of Rangat Biryani and are **not** covered by the MIT license.
