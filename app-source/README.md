# Rangat Biryani app

**What is live now:** the WhatsApp version in `/app`, which has no server. `npm run publish:site` rebuilds it, `npm run android:whatsapp` prepares the Android app, `npm run test:whatsapp` tests it. Owner instructions are in `app/README.md`. The server, database and kitchen dashboard below are finished but not online.

Customer app (web, Android, iPhone), kitchen dashboard and server, in one project.

- `shared/` menu seed and every business rule (prices, hours, offers, delivery fees)
- `server/` the backend. `service.js` holds all routes, `repo-pg.js` the PostgreSQL storage
- `web/src` customer app, `web/admin` kitchen dashboard, `web/demo` side-by-side preview
- `android/`, `ios/` phone projects (Capacitor 9)
- `store/` icon, banner, screenshots. `docs/` launch guide, store listing

## Run it
Node 24 and PostgreSQL. Copy `.env.example` to `.env`, then `npm ci` and `npm run dev`. Customer app at `/`, dashboard at `/kitchen`.

## Test it
`npm test` runs the rules and API on memory and on PostgreSQL (`TEST_DATABASE_URL`, which is **wiped**).
`CHROME=/path/to/chrome npm run test:e2e` drives a customer phone and the kitchen through real orders (`E2E_DATABASE_URL`, also **wiped**).
`npm run test:a11y` checks every screen for accessibility.

## Worth knowing
- The phone sends dish ids and quantities. The server prices everything; a mismatch is refused.
- The first-order offer is held by a unique row per phone number, so it cannot be claimed twice.
- An online order reaches the kitchen only after the server confirms the money with Razorpay.
- Customers have no password. A random key on their phone owns their orders, and staff routes need a sign-in.
- `npm run android:kitchen`, then `./gradlew assembleDebug -Pkitchen`, builds the kitchen practice app. Real orders use `/kitchen` in Chrome, which can ring when closed.
- Without `API_BASE`, `npm run android` builds a self-contained preview that never contacts a server.
