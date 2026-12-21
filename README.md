# PackProof v3.4 — Dermatouch / Cloud Wellness

Packing-proof app: the packer enters a DOC number → takes box photos in the in-app camera → photos go straight to Google Drive, and a log goes to Google Sheets.
Hosting: **GitHub → Netlify** (frontend) + **Google Apps Script** (backend).

## Folder structure
```
app/            ← Netlify publishes ONLY this folder (built output; do not edit index.html by hand)
  index.html  config.js  sw.js  manifest.webmanifest  icons/  assets/fonts/
apps-script/    ← Google Apps Script backend
  Code.gs       main backend (API, users, Drive upload, order sheet, overview, reship log)
  Relay.gs      deploy in a 2nd Google account when the 15 GB fills up (optional)
  appsscript.json
src/            ← real source code (edit here)
  index.template.html
  styles/  01-base … 05-motion-reship.css   (ORDER.txt = join order)
  js/      01-app-core … 32-boot.js          (ORDER.txt = join order)
  assets/logo/
tools/build.py  ← src/ → app/index.html
tests/          ← server tests (Google mock) + dev server + browser e2e
netlify.toml
```

## Changing the code
```
edit files in src/   →   python3 tools/build.py   →   commit app/ + src/   →   Netlify auto-deploys
```
Run the tests (optional): `node tests/server.test.js <order-sheet-export.csv>`

## 1) Backend setup (Apps Script) — one time
1. script.google.com → New project → paste `apps-script/Code.gs`. (Project Settings → enable "Show appsscript.json" and paste the provided `appsscript.json`.)
2. Run `AUTHORIZE_ONCE` from the editor once → Allow.
3. Deploy → New deployment → **Web app** → Execute as: **Me**, Who has access: **Anyone** → copy the `/exec` URL.
4. Put that URL into `API_URL` in `app/config.js`.
5. Code changes later: Deploy → Manage deployments → ✏️ → Version: **New version** (the URL stays the same).

The account running the script needs **Editor** access to the main photo folder `1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H` and the order sheet.

## 2) Netlify setup
1. Push the repo to GitHub → Netlify → Add new project → Import from GitHub.
2. Build command: *(leave empty)* · Publish directory: **app** (netlify.toml already sets this).
3. **Remove the login screen:** Project configuration → General → **Visitor access** → Project visibility → **Public**. (New projects are private by default — that is why the login appeared.)
4. Credits: Free plan = 300 credits/month. Each production deploy ≈15 credits, so ~20 pushes a month is fine. Photo uploads go directly to Google and use **zero** Netlify credits. Only the app files (~0.6 MB, and the service worker caches them) count as bandwidth.

## 3) First use
- Open the site → create the first admin (name + 4-digit PIN).
- Admin → Users → add a user (male/female icon or photo) → **Share link** → send it on WhatsApp. The user taps the link → no login → "Add to Home screen".
- If a link leaks: Admin → Users → **Regenerate link** (the old link stops working immediately).

## 4) Reship (new)
When a courier loses a shipment or delivers it damaged, it gets reshipped.
- **Setup (admin):** create a "Reship Photos" folder in Drive → give the script account **Editor** access → paste its link into Admin → *Order Sheet & App Settings* → **🔁 Reship → Reship photos folder** → Save. (The app first test-writes to the folder; if it has no access it shows an error.)
- Reship sheet (optional): paste your own Google Sheet link; if left empty, the app creates a **"PackProof Reship Log"** sheet itself (tab "Reship").
- **Use:** Home → 🔁 Reship tile (or Box Photo → Reship) → DOC no. → reason (Lost / Damaged / RTO / Wrong delivery / Other) → old courier + AWB → new courier + AWB → remarks → camera photos → Submit.
- Photos: `Reship folder / DOC-PI-xxxx / dd-MM-yyyy / Rxxxxx-BOX-1.jpg` — reship photos only, separate from normal box photos.
- Sheet columns: Date, Time, Doc Number, Party Name, Reason, Old Courier, Old AWB, New Courier, New AWB, Boxes, Photos, Remarks, Reshipped By, Photo Folder, Reship ID.
- If no reship folder is set, photos go to a "Reship" subfolder inside the main PackProof folder.

## 5) When the 15 GB fills up
Admin → Storage → add another folder / relay → auto-failover. Note: Drive space is counted against **the owner account of the files**, so to get new space, deploy `Relay.gs` in a **second Google account** and paste its URL in Storage.

## What changed in v3.4
- "Short" / inventory removed from the whole app and from Code.gs.
- Custom ❌ → **Reship** ✅ (separate Drive folder + separate Sheet log, idempotent, retries when offline).
- Self-hosted fonts: Montserrat (headings) + DM Sans (text), no Google Fonts dependency.
- Animations: screen-to-screen View Transitions, cards/menus/chips spring in, button shine, nav bounce, scroll shadow; lists don't flicker every 5 s.
- Bug fixes: storage target IDs could clash in the same millisecond (failover hit the wrong folder); screen-transition loop fix.
