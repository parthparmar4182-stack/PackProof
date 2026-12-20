# PackProof v3.1 — Dermatouch

Packing proof photo app. UI GitHub + Netlify par chalta hai, aur data Google Apps Script + Google Drive me save hota hai.

## Is folder me kya hai
| File | Kaam |
|---|---|
| `index.html` | Poori app |
| `config.js` | **Yahan Apps Script ka URL daalna hai** |
| `manifest.webmanifest`, `icons/` | Phone par "Install app" / Home screen icon |
| `sw.js` | App bina internet ke bhi khul jaye |
| `netlify.toml` | Netlify settings (camera permission, cache) |

---

## Step 1 — Apps Script (backend) update karo
1. Purana Apps Script project kholo.
2. `Code.gs` ka pura code hata kar naya `Code.gs` paste karo. (Purani `Index` HTML file ab zaroori nahi hai, chaho to delete kar do.)
3. Function list me `AUTHORIZE_ONCE` chuno → **Run** → saari permissions **Allow** karo.
4. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.**
   - Execute as: **Me**
   - Who has access: **Anyone**
5. **Web app URL** copy karo (`https://script.google.com/macros/s/……/exec`).

## Step 2 — config.js me URL daalo
`config.js` kholo aur `PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE` ki jagah apna URL paste karo:
```js
window.PACKPROOF_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfy....../exec'
};
```
(Agar ye step bhool gaye to bhi chalega — app pehli baar khulne par URL maang lega.)

## Step 3 — GitHub par daalo
1. github.com → **New repository** → naam `packproof` → Create.
2. **Add file → Upload files** → is folder ki **saari files aur `icons` folder** drag karo → **Commit**.

## Step 4 — Netlify se jodo
1. app.netlify.com → **Add new site → Import an existing project → GitHub** → `packproof` repo chuno.
2. Build command: *khali chhodo*. Publish directory: `.`  → **Deploy**.
3. Netlify aapko link dega, jaise `https://packproof-dermatouch.netlify.app`. (Site settings → Change site name se naam badal sakte ho.)
4. Aage se GitHub par jo bhi file update karoge, Netlify 1 minute me khud update kar dega.

## Step 5 — Phone par
- Chrome me Netlify link kholo → menu ⋮ → **Install app / Add to Home screen**. Ab ye normal app ki tarah khulega.
- Pehli baar: **Admin account** banao → Admin Panel → **Users** → har packer ko add karo (naam, male/female, PIN, chaho to photo).
- Packer apna **naam + PIN** dalke login karega. Login screen par kisi aur ka naam nahi dikhta, aur har user ko sirf apna data dikhta hai. Admin ko poori team ka data dikhta hai.

---

## Drive full hone par
Admin Panel → **Storage** → **Nayi Storage** → "Dusra Google Account". Ye steps app me hi likhe hain: `Relay.gs` dusre Gmail me paste karo → key daalo → deploy karo → URL app me paste karo.
Main Drive full hote hi app khud dusri storage par chala jayega.
> Dhyan do: dusre Gmail ka sirf folder link dalne se nayi jagah **nahi** milti. Google ke niyam me file jo account banata hai, storage usi ki lagti hai.

## Admin PIN bhool gaye?
Apps Script editor me `RESET_ADMIN_PIN_TO_1234` Run karo → login karke PIN turant badlo.
