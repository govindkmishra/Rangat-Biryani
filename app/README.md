# Rangat Biryani app: how to run it from GitHub

- **App in the browser:** https://govindkmishra.github.io/Rangat-Biryani/app/
- **Android download:** https://govindkmishra.github.io/Rangat-Biryani/app/Rangat-Biryani.apk

Orders open in WhatsApp, addressed to 9870543242, with the full bill. There is no server.

## Daily changes: edit `kitchen.json`

Open `app/kitchen.json` on GitHub, tap the pencil, change it, then tap **Commit changes**. Phones pick it up in about 5 minutes.

| To do this | Change this |
|---|---|
| Stop taking orders | `"taking_orders": false` (back to `true` to start again) |
| Mark dishes sold out | `"sold_out": ["Solo Rangat", "Shahi Seekh Kebab"]` (back to `[]` when they return) |
| Close on a holiday | `"closed_dates": ["2027-03-04"]` (year-month-day) |
| Change hours | `"opens": "18:00"`, `"closes": "23:00"` (24-hour clock) |
| Change the weekly off | `"weekly_off": ["Tuesday"]` |

Spell dish names as they appear in the app. Keep the quotes and commas. If the file has a mistake, the app keeps using the last good version, and GitHub shows a red cross beside your change.

## Prices

Change the price in `assets/js/menu-data.js`. The website and the app both read it. `kitchen.json` affects the app only, not the website.

## New dishes, photos, offers, delivery fees or design

These are in `app-source/` and need a new build: in `app-source`, run `npm ci`, then `npm run publish:site`, and build Android with `npm run android:whatsapp`.
