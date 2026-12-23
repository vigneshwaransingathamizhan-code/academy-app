# Academy Fee Management

Firebase Realtime Database + static frontend (GitHub Pages / Firebase Hosting).

## Setup

1. Create Firebase project → enable Realtime Database (test mode) + Authentication (Email/Password).
2. Copy web config into `public/js/firebase-config.js`.
3. `npm install`
4. `firebase login && firebase use --add`
5. Download service account key → `scripts/serviceAccountKey.json`.
6. `npm run seed:admin -- admin@academy.com YourPass123 "Admin Name"`
7. `npm run seed:plans`
8. `firebase deploy --only database`
9. `npm run dev` → open http://localhost:5000
10. Sign in with the admin account.
11. Export Sheets CSVs → `scripts/csv/` → `npm run migrate`.
12. Push to `main` for GitHub Actions auto-deploy.

## Adding a New Module

1. Create `public/js/modules/<name>/index.js` exporting `init(ctx)`.
2. Import it in `public/js/app.js`.
3. Add an entry to `MODULES` array in `app.js`.
4. Add `<section id="page-<name>" class="page hidden"></section>` to `public/index.html`.
5. If it belongs under **Fee**, add it to the `fee.children` array instead.

Nothing else needs to change — sidebar, routing, and lazy init are automatic.
