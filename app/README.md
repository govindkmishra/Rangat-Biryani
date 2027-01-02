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

These are in `app-source/`. To release a change:

1. Raise `"version"` in `app-source/package.json`, for example from `1.3.0` to `1.3.1`.
2. In `app-source`, run `npm ci`, then `npm run publish:site`.
3. Commit everything and merge it into `main`.

Installed Android apps (version 1.3 and later) download the change quietly and show it the next time the app is opened fresh. Saved orders stay. If an update does not open properly, the app goes back to the last good version by itself. Never edit the files in `app/update/` by hand.

## When a new Android download is needed

Only for changes to the phone part of the app: its icon, its name, a new permission or a new phone feature. Then build with `npm run android:whatsapp`, sign with the same key and replace `app/Rangat-Biryani.apk`.
