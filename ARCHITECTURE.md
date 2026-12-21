# Architecture (short)

**Frontend (app/index.html, built from src/)** — single-page vanilla JS, PWA.
- `04-outbox` IndexedDB queue: every photo is saved to IDB first → then uploaded (retry/backoff, idempotent jobId). Photos survive the screen turning off, the app closing or no network.
- `11-in-app-camera` getUserMedia camera — nothing is saved to the phone gallery. Gallery upload works only when the admin turns on `allowGallery`.
- `05-language-hinglish` DOM translator (Hinglish ↔ English).
- `21-notifications` pack reminder ("<Name>, did you put the right SKUs in box 1?") + pending reminder.
- `22-reship` reship form → outbox (kind `reship`) → `logReship` (10 retries).

**Backend (apps-script/Code.gs)** — `doPost({fn,args})` → whitelist `apiMap_()`.
- Auth: HMAC token (365 days) + personal invite link `?u=CODE`; admin PIN SHA-256 + salt.
- Every user sees only their own data; the admin sees all.
- Storage: list of targets (Drive folders / Relay) → `saveWithFailover_` moves to the next target automatically when one is full.
- Overview: order sheet (Name, DOC No., Product, SKU, Qty) vs upload log → complete / pending / pending pcs / aging / week chart (cached 60 s).
- Reship: `uploadPhoto(kind:'reship')` → reship folder; `logReship` upserts into the Reship sheet (by Reship ID).

**API calls:** text/plain POST (no CORS preflight) → Apps Script /exec.
