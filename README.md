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

## What changed in v4.1 — new UI, instant sheet, courier logos

- **New look on every screen**: indigo/violet theme, floating glass bottom nav with a sliding indicator, animated self-drawing icons, softer page transitions. Home has a live hero (pending qty, today's progress ring, DOC left / packed today).
- **Sheet read is instant**: a DOC opens from the phone's own copy of the order index, so there's no wait. On the server a 1-minute trigger (`warmPackIndex`, installed automatically the first time the app asks for the index) keeps that index cached, so phones never wait for the sheet to be read.
- **Courier logos** (official logos from each courier's website) in Courier Manifest, Reship, the order card and Home's "Aaj ka dispatch" strip. Home counts today's dispatch per courier from PI → DISPATCH + DAY DISPATCH.
- Deploy: paste the new `Code.gs`, then Deploy → Manage deployments → edit → **New version**. Google will ask for permission once, because the app now creates the 1-minute trigger.

## What changed in v4.0 — Pack verify
- **Home = packing overview:** Pending DOC, Pending Qty, Aaj packed (DOC + qty), ageing bar (Aaj / Kal / 2+ din), searchable pending list. Box / Bulk tiles removed from Home.
- **Pack screen (new nav tab "Pack"):** DOC type / scan → every SKU as a card with product image, size badge, required qty and case breakdown (from `src/data/products.json`).
  - Scan the product EAN (camera via BarcodeDetector / ZXing fallback, or a USB/Bluetooth scanner gun) or tap the card → enter counted qty on a big numpad.
  - Blocks: wrong product, unknown barcode, more than required, wrong size when one DOC has two sizes of the same product (packer must pick the size in hand). Red full-screen error + sound + vibration.
  - Only when every SKU matches exactly → box count + one photo per box → **Packing Complete**.
- **Sheet:** `submitPack` re-checks every SKU/qty against the DATA tab, then appends `DATE, DOC NO` to the **PACKING** tab (the PI script turns that into PACKING = Done). PI is written directly only if the admin sets `writePI`. Audit rows go to the "Pack Log" tab of the PackProof Upload Log.
- **Fast DOC lookup:** the server builds a compact pending index (DATA minus PI Done / PACKING) once a minute and caches it; phones keep a copy, so a DOC opens instantly and offline.
- **Product master:** `src/data/products.json` (sku, name, case, ean) + `app/assets/products/<SKU>.webp`. Fill the `ean` field (or Admin `eans` setting) to enable scanning; `requireScan` makes scanning mandatory for packers.
- Tests: `node tests/pack.test.js` (no private data needed).

## What changed in v3.4
- "Short" / inventory removed from the whole app and from Code.gs.
- Custom ❌ → **Reship** ✅ (separate Drive folder + separate Sheet log, idempotent, retries when offline).
- Self-hosted fonts: Montserrat (headings) + DM Sans (text), no Google Fonts dependency.
- Animations: screen-to-screen View Transitions, cards/menus/chips spring in, button shine, nav bounce, scroll shadow; lists don't flicker every 5 s.
- Bug fixes: storage target IDs could clash in the same millisecond (failover hit the wrong folder); screen-transition loop fix.

## v5 (test environment — not deployed)
- Packing: no number pad. Scan once or tap a card → one-tap "✓ N pcs pack kiye". Case reminder (FULL CASE, which case size to use when a SKU has two).
- Swipe mode (Profile → Swipe mode): right = in the box, left = later. Scanning = swipe right.
- Box checklist (Admin → Box checklist & Training video) must be ticked before "Packing Complete".
- Pack summary image saved in the DOC's Drive folder; Pack Log sheet gets Mode / Checklist / Time taken.
- Products (Admin): SKU, name, case sizes, box dimension + weight, EAN, photo. Excel (.xlsx) / CSV import with preview. Packers can add a new SKU (photo + EAN).
- Box size search for everyone (cases, dimension, weight, empty cartons).
- Courier add with logo; admin can change any courier's logo (Manifest → Edit / Logo).
- New role "Dispatch": Home + Dispatch check (packed, not dispatched DOCs; ✓ Mila / ✗ Nahi mila → "Dispatch Check" tab in the log book).
- 4 colour themes, new logo animation (tap to skip), photos 1280 px + 4 parallel uploads.
- Box step: type the box count; every box is a photo OR a swiped "Full box" (no photo). Pack summary lists each box.
- Photo tab uploads also get a DOC-SUMMARY picture in the DOC folder (newest replaces old).
- Admin → Order Sheet: connect another Google Sheet (link + DATA / PI / PACKING tab names + Test).
- Server: new functions getCatalog, adminSaveProducts, addNewSku, setCourierLogo, getDispatchList, dispatchCheck. Tests: `node tests/v5.test.js`.
