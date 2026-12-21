/* =====================================================================
 *  LANGUAGE: Hinglish (default) / English
 *  The app is written in Hinglish. In English mode every text node,
 *  placeholder and toast is translated on the fly (MutationObserver):
 *  exact phrases first, then phrase fragments inside dynamic text.
 * ===================================================================== */
var EN = {
  'Box Photo': 'Box Photo', 'Ek-ek box': 'One box at a time', 'Bulk Upload': 'Bulk Upload', 'Camera / Gallery': 'Camera / Gallery',
  'Courier Manifest': 'Courier Manifest', 'Pickup proof': 'Pickup proof', 'Overview': 'Overview', 'Pending / complete': 'Pending / complete',
  'Kya photo le rahe ho?': 'What are you photographing?', 'Photo lo': 'Take photo', 'Camera app ke andar hi khulega': 'Camera opens inside the app',
  'Doc Number': 'Doc Number', 'Bill / Checklist': 'Bill / Checklist', 'Box Number': 'Box Number', 'Is phone se': 'From this phone',
  'Mere sab orders': 'All my orders', 'Poori team': 'Whole team', 'Home': 'Home', 'Bulk': 'Bulk', 'Uploads': 'Uploads', 'History': 'History',
  'Har photo ka status': 'Status of every photo', 'Profile': 'Profile', 'Dark mode': 'Dark mode', 'Admin Panel': 'Admin Panel',
  'Users, storage, sheet, reports': 'Users, storage, sheet, reports', 'Pending': 'Pending', 'Aaj upload': 'Uploaded today', 'Draft': 'Draft',
  'Queue': 'Queue', 'Ho gaye': 'Done', 'Clear': 'Clear', 'Preview': 'Preview', 'Upload': 'Upload', 'Party': 'Party', 'Label': 'Label', 'File': 'File',
  'WhatsApp': 'WhatsApp', 'QR Sticker': 'QR Sticker', 'Naya Order': 'New order', 'Bill/Checklist': 'Bill/Checklist',
  'Courier chuno → photo': 'Pick courier → photo', 'Date chuno': 'Pick date', 'Aaj': 'Today', 'Kal': 'Yesterday', 'Sab': 'All',
  '✎ Edit': '✎ Edit', '✓ Ho gaya': '✓ Done', 'Naya Courier': 'New courier', 'Upload baaki': 'Not uploaded', 'Aur page jodo': 'Add another page',
  'Manifest Upload karo': 'Upload manifest', 'Hatao': 'Remove', 'Is din ka koi manifest nahi': 'No manifests for this day', '✓ Uploaded': '✓ Uploaded',
  'Mere recent orders': 'My recent orders', 'Sab dekho': 'See all', 'Orders aaj': 'Orders today', 'Manifest aaj': 'Manifests today',
  'Meri total photos': 'My total photos', 'aaj ke box': 'boxes today', 'Doc number → seedha photo': 'Doc number → straight to photo',
  'Abhi koi upload nahi. "Box Photo" se shuru karo.': 'No uploads yet. Start with "Box Photo".',
  'Pending to pack · live': 'Pending to pack · live', 'pcs': 'pcs', 'docs': 'docs', 'kal se': 'from yesterday+', 'short': 'short',
  'Aaj aaye': 'In today', 'Pack hue': 'Packed', 'complete': 'complete', 'Pichle 7 din': 'Last 7 days', 'Aaye': 'In',
  'Orders vs uploaded proof': 'Orders vs uploaded proof', '7 din': '7 days', '30 din': '30 days', '7 Din': '7 days', '30 Din': '30 days',
  'Total orders': 'Total orders', 'Complete (photo ho gayi)': 'Complete (photos done)', 'Pending docs': 'Pending docs', 'Pending pcs': 'Pending pcs',
  'Pending SKUs': 'Pending SKUs', 'Short SKUs (stock kam)': 'Short SKUs (low stock)', 'Short (stock tab nahi)': 'Short (no stock tab)',
  'Complete': 'Complete', 'Aaj ke': "Today's", 'Kal ke': "Yesterday's", 'Purane (2+ din)': 'Older (2+ days)',
  'Upload baaki — Pending docs': 'Not uploaded — Pending docs', 'Doc ya party se dhundo…': 'Search doc or party…',
  'Koi pending order nahi!': 'No pending orders!', 'Aur dikhao': 'Show more', 'Stock kam — Short SKUs': 'Low stock — Short SKUs',
  'Sab pending SKUs ka stock hai.': 'All pending SKUs are in stock.', 'Sabse zyada pending SKUs': 'Most pending SKUs',
  'Abhi complete hue': 'Recently completed', 'Aaj kisne kitne orders complete kiye': 'Orders completed today by person', 'Updated': 'Updated',
  'Overview ke liye internet chahiye': 'Overview needs internet', 'Kal se': 'Since yesterday',
  'Apna personal link kholo': 'Open your personal link',
  'Ye app aapke apne link se khulta hai — koi password nahi. Admin aapko WhatsApp par link bhejega; use ek baar kholo, phir app seedha khulega.': 'This app opens from your own link — no password. Your admin will send it on WhatsApp; open it once and the app opens directly after that.',
  'Admin se apna link lo': 'Get your link from the admin', 'Link Chrome me kholo': 'Open the link in Chrome', 'Menu ⋮ → "Install app" — bas!': 'Menu ⋮ → "Install app" — done!',
  'Admin login': 'Admin login', 'Admin ka naam': "Admin's name", 'Pehle apna naam likho': 'Type your name first', 'Internet chahiye': 'Internet needed', 'Galat PIN': 'Wrong PIN',
  'Link': 'Link', 'WhatsApp par bhejo': 'Send on WhatsApp', 'Link copy karo': 'Copy link', 'Naya link (purana band)': 'New link (old one stops)',
  'Naya link banayein?': 'Create a new link?', 'Naya link banao': 'Create new link', 'Link ban raha hai…': 'Creating link…',
  'Link kholne ke liye internet chahiye': 'Opening the link needs internet',
  'Notifications': 'Notifications', 'Phone notifications ON karo': 'Turn on phone notifications', 'Abhi koi notification nahi': 'No notifications yet', 'Sab saaf karo': 'Clear all',
  'Notifications ON karein?': 'Turn notifications on?', 'Haan, ON karo': 'Yes, turn on', 'Baad me': 'Later',
  'Upload complete, atki photo, pending orders aur packing reminder (aapke naam ke saath) phone par aayenge.': 'You will get upload complete, stuck photo, pending orders and packing reminders (with your name) on your phone.',
  'Upload, pending orders aur packing reminder yahan aayenge': 'Uploads, pending orders and packing reminders will show here',
  'Is phone par notifications support nahi': 'Notifications are not supported on this phone', 'Permission nahi mili — Chrome settings se allow karo': 'Permission denied — allow it in Chrome settings',
  'Band karne ke liye Chrome settings → Notifications': 'To turn off: Chrome settings → Notifications', 'Phone notifications': 'Phone notifications', 'Language / भाषा': 'Language',
  'band karne se pehle check karo': '— check before sealing', 'Haan, sahi pack kiya — Photo lo': 'Yes, packed correctly — take photo', 'Abhi nahi': 'Not now',
  'Is doc ki SKU list nahi mili — box ka maal dhyan se check karo.': 'SKU list not found for this doc — check the box contents carefully.',
  'Sahi SKU': 'Right SKU', 'Sahi qty': 'Right qty', 'Tape / seal': 'Tape / seal', 'Har box': 'Every box', 'Product': 'Product',
  'Camera permission chahiye': 'Camera permission needed', 'Address bar me 🔒 / ⓘ icon dabao': 'Tap the 🔒 / ⓘ icon in the address bar',
  'Permissions → Camera → Allow': 'Permissions → Camera → Allow', 'Wapas aakar "Dobara try" dabao': 'Come back and tap "Try again"',
  'Photos sirf app ke andar li jaati hain, isliye phone ki Gallery me save nahi hoti.': 'Photos are taken only inside the app, so they are never saved to the phone Gallery.',
  'Dobara try': 'Try again', 'Band karo': 'Close', 'Gallery se upload band hai — camera use karo': 'Gallery upload is off — use the camera',
  '🔒 Photo sirf app ke andar li jaati hai — phone ki Gallery me save nahi hoti.': '🔒 Photos are taken inside the app — never saved to the phone Gallery.',
  'Gallery se chuno': 'Choose from gallery', 'Gallery se kai photos chuno': 'Choose many photos from gallery', 'Camera — lagatar photo lo': 'Camera — shoot continuously',
  'Pehla Box Number': 'First box number', 'Pehle Doc Number dalo': 'Enter the doc number first', 'Clear ': 'Clear ',
  'Upload karo': 'Upload', 'Dobara photo lo': 'Retake photo', 'Is box ki ek aur layer jodo (optional)': 'Add another layer to this box (optional)',
  'Photo hata dein?': 'Remove photo?', 'Ye photo delete ho jayegi aur nayi le sakte ho.': 'This photo will be deleted and you can take a new one.',
  'Haan, dobara lo': 'Yes, retake', 'Haan, hatao': 'Yes, remove', 'Upload ho gaya!': 'Uploaded!', 'Upload ho raha hai…': 'Uploading…', 'Retry hoga': 'Will retry',
  'Queue me hai (offline)': 'Queued (offline)', 'Upload shuru…': 'Starting upload…', 'Storage full': 'Storage full', 'Drive me safe hai': 'Safe in Drive',
  'Aap agla photo le sakte ho, ye background me upload hota rahega.': 'You can take the next photo; this keeps uploading in the background.',
  '🔗 Drive me dekho': '🔗 View in Drive', '🗑 Galat photo? Hatao': '🗑 Wrong photo? Remove', 'Drive se delete karein?': 'Delete from Drive?',
  'Ye photo Google Drive se hata di jayegi.': 'This photo will be removed from Google Drive.', 'Delete': 'Delete', 'Cancel': 'Cancel', 'OK': 'OK',
  'Upload hone do, fir share karo': 'Let it upload, then share', 'Photo hata di': 'Photo removed',
  'Box number badlo': 'Change box number', 'Save': 'Save', 'Sab photos hata dein?': 'Remove all photos?', 'Haan, hatao ': 'Yes, remove',
  'Do photo ka same box number hai — theek karo': 'Two photos have the same box number — fix it',
  'App khula rakho — screen on rahegi. Band ho gaya to dobara kholne par wahi se chalu hoga.': 'Keep the app open — the screen stays on. If it closes, it resumes when reopened.',
  'Offline — internet aate hi upload hogi.': 'Offline — will upload when internet is back.', 'Offline — internet aate hi upload hogi': 'Offline — will upload when internet is back',
  'Kholo': 'Open', 'Naya Courier ': 'New courier', 'Ye courier sab phones par dikhega.': 'This courier will show on all phones.', 'Add karo': 'Add',
  'Naam likho': 'Type a name', 'Ye courier pehle se hai': 'This courier already exists', 'List se hat jayega (purane manifest Drive me safe rahenge).': 'It will be removed from the list (old manifests stay safe in Drive).',
  'Koi courier nahi — "Naya Courier" se add karo': 'No couriers — add one with "New courier"', 'Ye manifest abhi upload nahi hua.': 'This manifest is not uploaded yet.',
  'Internet nahi hai. Photos phone me safe hain — net aate hi apne-aap upload hongi.': 'No internet. Photos are safe on the phone and will upload automatically when it is back.',
  'Draft — upload nahi kiye': 'Drafts — not uploaded', 'Sab upload ho chuka hai. Koi photo pending nahi.': 'Everything is uploaded. No photos pending.',
  'List saaf karein?': 'Clear the list?', 'Sirf ye list saaf hogi. Drive aur History me sab safe rahega.': 'Only this list is cleared. Everything stays safe in Drive and History.',
  'Saaf karo': 'Clear', 'Photo delete karein?': 'Delete photo?', 'List se hatayein?': 'Remove from list?', 'Haan': 'Yes',
  'Ye photo ABHI TAK upload nahi hui. Delete karne par hamesha ke liye chali jayegi.': 'This photo is NOT uploaded yet. Deleting it removes it forever.',
  'Sirf is list se hategi — Drive me photo safe rahegi.': 'Only removed from this list — the photo stays safe in Drive.',
  'Upload nahi kiya (preview me)': 'Not uploaded (in preview)', 'Line me hai…': 'Waiting…', 'Offline — internet ka intezaar': 'Offline — waiting for internet',
  'Storage full — admin ko batao': 'Storage full — tell the admin',
  'Doc number, party ya naam se dhundo…': 'Search by doc, party or name…', 'Kuch nahi mila': 'Nothing found', 'Abhi tak koi upload nahi': 'No uploads yet',
  'CSV export': 'CSV export', 'Server history ke liye internet chahiye': 'Server history needs internet', 'Drive folder kholo': 'Open Drive folder',
  'Is order me photo jodo': 'Add photos to this order', 'Lookup & PDF': 'Lookup & PDF',
  'Abhi koi link nahi — upload hone do': 'No links yet — let it upload', 'Sticker ban raha hai…': 'Making sticker…', '🖨️ Print': '🖨️ Print', '💾 Save': '💾 Save', '📤 Share': '📤 Share',
  'Pop-up allow karo': 'Allow pop-ups', 'Apna PIN badlo': 'Change my PIN', 'Logout': 'Logout', 'Logout karein?': 'Log out?',
  'Dobara aane ke liye personal link chahiye': 'You need your personal link to come back',
  'Is phone par dobara kholne ke liye Admin se apna personal link lena padega.': 'To open it on this phone again you will need your personal link from the admin.',
  'Admin login se wapas aa sakte ho.': 'You can come back with admin login.', 'PIN badlo': 'Change PIN', 'Purana PIN': 'Old PIN', 'Naya PIN': 'New PIN', 'Naya PIN dobara': 'Repeat new PIN',
  'Naya PIN 4 digit ka aur dono same hone chahiye': 'New PIN must be 4 digits and both must match', 'PIN badal gaya ✓': 'PIN changed ✓',
  'Profile photo': 'Profile photo', 'Apni photo lagao — ye sirf app me aapke naam ke saath dikhegi.': 'Add your photo — it only shows in the app next to your name.',
  'Camera se photo lo': 'Take with camera', 'Photo hatao': 'Remove photo', 'Chehra gol ke andar rakho': 'Keep your face inside the circle', 'Selfie': 'Selfie',
  'Photo set ho rahi hai…': 'Setting photo…', '✨ Photo lag gayi': '✨ Photo updated', 'Save ho raha hai…': 'Saving…',
  'Sirf admin ke liye': 'Admins only', 'Setup': 'Setup', 'Reports': 'Reports', 'Maintenance': 'Maintenance', 'Users': 'Users',
  'Packers add / edit, PIN reset, male/female avatar': 'Add / edit packers, links, male/female avatar', 'Storage (Google Drive)': 'Storage (Google Drive)',
  'Drive bhar gayi? Naya folder / dusra account jodo': 'Drive full? Add a folder / another account', 'Order Sheet & App Settings': 'Order Sheet & App Settings',
  'Sheet, DOC-PI- prefix, stock tab, gallery rule': 'Sheet, DOC-PI- prefix, stock tab, gallery rule',
  'Total / complete / pending orders, qty, short SKUs': 'Total / complete / pending orders, qty, short SKUs', 'Manager Dashboard': 'Manager Dashboard',
  'Aaj / 7 din / 30 din, packer leaderboard': 'Today / 7 / 30 days, packer leaderboard', 'Order Lookup & PDF': 'Order Lookup & PDF',
  'Kisi bhi order ki saari photos + PDF proof': 'All photos of any order + PDF proof', 'Missing Proof Check': 'Missing Proof Check',
  'Doc list paste karo — bina photo wale lal': 'Paste a doc list — ones without photos turn red', 'Upload Log Sheet': 'Upload Log Sheet', 'Har order ki ek row': 'One row per order',
  'Manifest Log Sheet': 'Manifest Log Sheet', 'Har manifest ki ek row': 'One row per manifest', 'Galat Doc folder theek karo': 'Fix wrong doc folders',
  '"DOC-PI8138" jaise folders ko "DOC-PI-8138" me merge karo': 'Merge folders like "DOC-PI8138" into "DOC-PI-8138"',
  'Packers & Admins': 'Packers & Admins', 'Naya User add karo': 'Add new user', 'Naya User': 'New user', 'User Edit': 'Edit user', 'Naam': 'Name', 'Gender': 'Gender',
  'Avatar color': 'Avatar colour', 'Role': 'Role', 'Packer': 'Packer', 'Admin': 'Admin', 'Male': 'Male', 'Female': 'Female', 'Admin PIN': 'Admin PIN',
  'PIN (optional — packer link se aate hain)': 'PIN (optional — packers use their link)', 'Active (login kar sakta hai)': 'Active (can use the app)',
  'Delete user': 'Delete user', 'Unki uploaded photos Drive me safe rahengi.': 'Their uploaded photos stay safe in Drive.', 'Admin ke liye PIN do': 'Set a PIN for the admin',
  'Storage': 'Storage', 'Drive full hone par auto-switch': 'Auto-switch when Drive is full', 'Nayi Storage add karo': 'Add new storage', 'Storage history': 'Storage history',
  'Active karo': 'Make active', 'Standby': 'Standby', 'Off': 'Off', 'Remove': 'Remove', 'Nayi Storage': 'New storage', 'Dusra Google Account': 'Another Google account',
  'Drive Folder link': 'Drive folder link', 'Folder link': 'Folder link', 'Connect karo': 'Connect', 'Relay code copy karo': 'Copy relay code', 'Relay Web App URL': 'Relay Web App URL',
  'Naam (optional)': 'Name (optional)', 'Storage add ho gayi ✓': 'Storage added ✓', 'Samajh gaya': 'Got it', 'Usage pata nahi': 'Usage unknown', 'Update ho raha hai…': 'Updating…',
  'Order Sheet & Doc': 'Order Sheet & Doc', 'Doc Number Format': 'Doc number format', 'Prefix': 'Prefix', 'Order Google Sheet': 'Order Google Sheet', 'Sheet link': 'Sheet link',
  'Order tab naam (optional)': 'Order tab name (optional)', 'Status tab naam (optional — Total Box, Dispatch)': 'Status tab name (optional — Total Box, Dispatch)',
  'Stock tab (Short SKUs ke liye)': 'Stock tab (for short SKUs)', 'Photo rules': 'Photo rules', 'Packers Gallery se purani photo upload kar sakein': 'Let packers upload old photos from Gallery',
  'Band rakhna best hai: proof hamesha live camera se hoga aur photo phone ki Gallery me save nahi hogi.': 'Best kept OFF: proof is always from the live camera and never saved to the phone Gallery.',
  'Test karo': 'Test', 'Test': 'Test', 'Test ke liye doc number (jaise 7468)': 'Doc number to test (e.g. 7468)',
  'Packer sirf number likhega, ye prefix apne-aap lagega. Isse "DOC-PI8138" jaisi galti kabhi nahi hogi.': 'Packers only type the number; the prefix is added automatically, so mistakes like "DOC-PI8138" never happen.',
  'Columns: Name · DOC No. · Product · SKU · Qty. Sheet script wale account ke paas khulni chahiye.': 'Columns: Name · DOC No. · Product · SKU · Qty. The script account must be able to open the sheet.',
  'Dashboard': 'Dashboard', 'Pichle 7 din (photos)': 'Last 7 days (photos)', 'Order Lookup': 'Order Lookup', 'Photos + PDF proof': 'Photos + PDF proof',
  'PDF Proof banao': 'Make PDF proof', 'Drive folder': 'Drive folder', 'Recent Orders': 'Recent orders', 'Abhi koi order nahi': 'No orders yet',
  'Doc numbers paste karo': 'Paste doc numbers', 'Check karo': 'Check', 'BINA PHOTO': 'NO PHOTO', 'PHOTO HAI': 'HAS PHOTO', 'Excel/CSV download': 'Excel/CSV download',
  'Doc folders theek karein?': 'Fix doc folders?', 'Shuru karo': 'Start', 'Theek hai': 'OK', 'Welcome to PackProof': 'Welcome to PackProof',
  'Pehli baar setup — Admin account banao. Packers ko aap baad me add karoge.': 'First-time setup — create the admin account. You will add packers later.',
  'Aapka naam (jaise Rahul Kumar)': 'Your name (e.g. Rahul Kumar)', '4 digit PIN': '4 digit PIN', 'PIN dobara': 'Repeat PIN', 'Server connect karo': 'Connect server',
  'Web App URL': 'Web App URL', 'Connect': 'Connect', 'Camera ke time app band ho gayi thi': 'The app was closed while the camera was open',
  'Logout ho gaya. Pending uploads safe hain.': 'Logged out. Pending uploads are safe.', '📷 Pichli photo wapas mil gayi — check karke upload karo': '📷 Your last photo was recovered — check and upload',
  '📋 Manifest photo wapas mil gayi': '📋 Manifest photo recovered', '🌐 Internet wapas — upload chalu': '🌐 Back online — uploading', 'Copied ✓': 'Copied ✓', 'Copy nahi hua': 'Copy failed',
  'Photo save ho rahi hai…': 'Saving photo…', 'Layer jod rahe hain…': 'Adding layer…', 'Photo process nahi hui': 'Photo could not be processed',
  'Drive storage full!': 'Drive storage full!', 'Sab Upload karo': 'Upload all', 'Ready': 'Ready', '📷 Camera': '📷 Camera', '🖼️ Gallery': '🖼️ Gallery',
  'Kam dikhao': 'Show less', 'Reship': 'Reship', 'Courier ne shipment kho diya? Dobara bhejo': 'Courier lost the shipment? Send it again',
  'Reship entry': 'Reship entry', 'Photos alag Reship folder me, record alag Reship sheet me': 'Photos go to a separate Reship folder, records to a separate Reship sheet',
  'Reship kyun?': 'Why reship?', 'Courier ne kho diya (Lost)': 'Courier lost it', 'Damaged / toota mila': 'Damaged', 'RTO / wapas aaya': 'RTO / returned',
  'Galat jagah delivery': 'Wrong delivery', 'Other': 'Other', 'Purana courier (jisne kho diya)': 'Old courier (who lost it)', 'Naya courier (ab kisse bhej rahe)': 'New courier (sending with)',
  'Purana AWB / tracking no. (optional)': 'Old AWB / tracking no. (optional)', 'Naya AWB / tracking no. (optional)': 'New AWB / tracking no. (optional)',
  'Remarks (optional) — jaise customer ne complain kiya': 'Remarks (optional) — e.g. customer complained', 'Reship box ki photos': 'Reship box photos',
  'Camera — reship box photos': 'Camera — reship box photos', 'Aur box ki photo lo': 'Photo another box', 'Doc Number dalo': 'Enter doc number',
  'Reship ka reason chuno': 'Pick a reason', 'Naya courier chuno': 'Pick the new courier', 'Kam se kam ek photo lo': 'Take at least one photo',
  'Naya reship / saaf karo': 'New reship / clear', 'Form saaf karein?': 'Clear the form?', 'Abhi ke reship uploads': 'Current reship uploads',
  'Saare reship': 'All reships', 'Mere reship': 'My reships', 'Abhi koi reship nahi': 'No reships yet', 'Reship sheet kholo': 'Open reship sheet',
  'Reship Log Sheet': 'Reship Log Sheet', 'Har reship ki ek row': 'One row per reship', '🔁 Reship': '🔁 Reship', 'Reship Drive folder': 'Reship Drive folder',
  'Reship log Google Sheet (optional)': 'Reship log Google Sheet (optional)', 'Reship photos ka Drive folder link': 'Drive folder link for reship photos',
  'Khali = app khud "PackProof Reship Log" banayega': 'Empty = app creates "PackProof Reship Log"',
  'Reship ki photos is alag folder me jayengi (andar Doc → Date folder). Record alag Google Sheet me.': 'Reship photos go to this separate folder (Doc → Date inside). Records go to a separate Google Sheet.',
  'Aaj complete': 'Completed today', 'Bill': 'Bill', 'Sheet, DOC-PI- prefix, Reship folder, gallery rule': 'Sheet, DOC-PI- prefix, Reship folder, gallery rule',
  'Total / complete / pending orders, qty, SKUs': 'Total / complete / pending orders, qty, SKUs', 'Offline — internet aate hi overview dikhega': 'Offline — overview shows when internet is back', 'offline copy': 'offline copy', 'Agla khali box: ': 'Next empty box: ', 'Party / SKU / Qty wali sheet, DOC-PI- prefix': 'Party / SKU / Qty sheet, DOC-PI- prefix'
};
// Fragments inside dynamic text (longest first is applied automatically).
var EN_FR = [
  [' photo upload ho rahi hain', ' photos uploading'], ['photo upload ke liye ruki hai', 'photos waiting to upload'], ['Tap karke upload karo', 'Tap to upload'],
  ['App khula rakho…', 'Keep the app open…'], ['Thodi der me dobara try', 'Retrying shortly'], ['Internet aate hi upload hogi', 'Uploads when internet is back'],
  ['Photo lo — ', 'Take photo — '], ['Agla Box (BOX ', 'Next box (BOX '], ['Ek aur photo (', 'One more photo ('], ['Agla khali box: ', 'Next empty box: '],
  ['⚠️ Ye box upload ho chuka — nayi photo replace karegi', '⚠️ Already uploaded — a new photo will replace it'],
  [' photo ready', ' photos ready'], ['Har click ek naya box: ', 'Each click is a new box: '], ['Batch complete ✓', 'Batch complete ✓'], ['Uploading ', 'Uploading '],
  [' photo Drive me pahunch gayi', ' photos are in Drive'], ['✅ Saari ', '✅ All '], [' failed — Retry', ' failed — Retry'],
  ['⚠️ Ye box pehle upload hai — replace hoga', '⚠️ Already uploaded — will be replaced'], ['⚠️ Same box number do baar', '⚠️ Same box number twice'],
  [' ki pending (upload nahi hui) photos delete ho jayengi.', ': pending (not uploaded) photos will be deleted.'], [' photo pending hai', ' photos pending'],
  [' photo abhi upload nahi hui hain.', ' photos are not uploaded yet.'],
  ['Fail: ', 'Failed: '], [' · dobara try ', ' · retry '], [' min me', ' min'], ['dobara try jaldi', 'retry soon'],
  ['Aaj ', 'Today '], ['Kal ', 'Yesterday '], ['Sab ', 'All '], [' dikhao', ''], ['Page ', 'Page '], [' ✓ · agla page lo ya Done dabao', ' ✓ · take next page or tap Done'],
  [' ✓ · ab BOX ', ' ✓ · now BOX '], [' ki photo lo', ''], [' page ready — ab Upload karo', ' pages ready — now upload'], [' box ready — "Sab Upload karo" dabao', ' boxes ready — tap "Upload all"'],
  [' ke mere manifest', ' — my manifests'], ['⬆️ ', '⬆️ '], [' manifest upload ho raha hai', ' manifest uploading'], [' photo upload ho rahi hain', ' photos uploading'],
  [' sheet me nahi mila.', ' not found in the sheet.'], ['Number check karo — photo fir bhi upload ho sakti hai.', 'Check the number — you can still upload photos.'],
  ['📷 Is doc ki ', '📷 This doc already has '], [' photo pehle se Drive me hai.', ' photos in Drive.'], [' uploaded', ' uploaded'],
  [' SKU · Total ', ' SKU · Total '], ['Packing: ', 'Packing: '], [' din se', ' days'], ['Suniye ', 'Hey '], [' — check before sealing', ' — check before sealing'],
  [' band karne se pehle check karo', ' — check before sealing'], ['Box band karne se pehle ', 'Before sealing, re-check '], [' SKU aur qty dobara check karo ✋', ' SKUs and quantities ✋'],
  ['SKU aur qty dobara check karo ✋', 'Re-check SKUs and quantities ✋'], [' orders pending', ' orders pending'], [' kal se baaki', ' from yesterday+'],
  [', sab orders complete!', ', all orders complete!'], [' photo Drive me', ' photos in Drive'], ['⚠️ Upload atka: ', '⚠️ Upload stuck: '],
  [' — app khud dobara try karega', ' — the app will retry'], ['Admin > Storage me nayi storage jodo', 'Admin > Storage: add new storage'],
  ['Admin ko batao — photos phone me safe hain', 'Tell the admin — photos are safe on the phone'], ['👋 Welcome ', '👋 Welcome '],
  ['Ab ye app aapke naam se chalega. Install karne ke liye Chrome menu ⋮ → Install app.', 'The app now runs under your name. To install: Chrome menu ⋮ → Install app.'],
  [' ka personal link', "'s personal link"], ['Ye link sirf ', 'Send this link only to '], [' ko bhejo. Isse kholte hi app unke naam se chalu ho jayega — koi login nahi.', '. Opening it starts the app under their name — no login.'],
  ['Purana link band ho jayega aur jin phones par wo khula hai wahan se ', 'The old link stops working and every phone using it will log out '], [' logout ho jayenge.', '.'],
  ['Account badla: ', 'Switched account: '], [' ko delete karein?', ' — delete?'], [' hatayein?', ' — remove?'], [' add ho gaya', ' added'], [' hata diya', ' removed'],
  ['🔄 ', '🔄 '], [' photo recover ho gayi', ' photos recovered'], ['Layer jud gaya · BOX ', 'Layer added · BOX '], ['Page jud gaya (', 'Page added ('], [' pages)', ' pages)'],
  ['Aur layer jodo (', 'Add another layer ('], [' abhi)', ' now)'], ['Sab Upload karo (', 'Upload all ('], [' 📷', ' 📷'], [' save ho rahi hai…', ' saving…'],
  [' (aap)', ' (you)'], ['Upload ho raha hai', 'Uploading'], ['Pehla Box Number', 'First box number'], ['aur purane (Sab me dekho)', 'older (see "All")'],
  ['Kya photo le rahe ho?', 'What are you photographing?'], ['Reship Submit karo (', 'Submit reship ('], [' photo)', ' photos)'], ['🔁 Reship ', '🔁 Reship '],
  [' upload ho raha hai', ' uploading'], ['✅ Reship logged: ', '✅ Reship logged: '], [' photo bhi hat jayengi (upload nahi hui).', ' photos will also be removed (not uploaded).'],
  ['Har click ek box: ', 'Each click is one box: '], ['Courier ne kho diya (Lost)', 'Courier lost it'], ['Drive: ', 'Drive: '], [' — photo phone me safe hai.', ' — photo is safe on the phone.'], [' — apne-aap dobara try hoga.', ' — retrying automatically.']
];
EN_FR.sort(function (a, b) { return b[0].length - a[0].length; });
function tr(s) {
  if (S.lang !== 'en' || s == null) return s;
  s = String(s);
  var t = s.trim();
  if (!t) return s;
  if (EN.hasOwnProperty(t)) return s.replace(t, EN[t]);
  var out = s, hit = false;
  for (var i = 0; i < EN_FR.length; i++) if (out.indexOf(EN_FR[i][0]) >= 0) { out = out.split(EN_FR[i][0]).join(EN_FR[i][1]); hit = true; }
  return hit ? out : s;
}
function trNode(n) {
  if (n.nodeType === 3) { if (n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName)) return; var v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
  if (n.nodeType !== 1 || /^(SCRIPT|STYLE|svg|path)$/i.test(n.nodeName)) return;
  ['placeholder', 'title', 'aria-label'].forEach(function (a) { if (n.hasAttribute && n.hasAttribute(a)) { var v = tr(n.getAttribute(a)); if (v !== n.getAttribute(a)) n.setAttribute(a, v); } });
  if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') return;
  for (var c = n.firstChild; c; c = c.nextSibling) trNode(c);
}
function i18nStart() {
  document.documentElement.lang = S.lang === 'en' ? 'en' : 'hi-Latn';
  if (S.lang !== 'en') return;
  trNode(document.body);
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      if (m.type === 'characterData') trNode(m.target);
      else if (m.type === 'attributes') trNode(m.target);
      else m.addedNodes.forEach(trNode);
    });
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label'] });
}
function langSwitch() {
  var w = h('div', { class: 'langsw' });
  [['hi', 'Hinglish'], ['en', 'English']].forEach(function (x) {
    w.appendChild(h('button', { class: S.lang === x[0] ? 'on' : '', onclick: function () {
      if (S.lang === x[0]) return;
      ls.set('pp3_lang', x[0]); toast(x[0] === 'en' ? 'Switching to English…' : 'Hinglish me badal rahe hain…');
      setTimeout(function () { location.reload(); }, 350);
    } }, x[1]));
  });
  return w;
}
