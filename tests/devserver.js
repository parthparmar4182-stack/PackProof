// Serves out/Index.html with a google.script.run shim that calls the real
// Code.gs (running on the in-memory GAS mock) over HTTP.
const http = require('http'), fs = require('fs'), vm = require('vm');
const { makeEnv, load } = require('./gasmock');
const raw = fs.readFileSync(process.argv[2] || process.env.ORDER_EXPORT, 'utf8');
function parseCSV(text){const rows=[];let row=[],cur='',q=false;for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;}else if(c==='"')q=true;else if(c===','){row.push(cur);cur='';}else if(c==='\n'){row.push(cur);rows.push(row);row=[];cur='';}else if(c!=='\r')cur+=c;}if(cur||row.length){row.push(cur);rows.push(row);}return rows;}
const tabs={};let name=null,buf=[];raw.split('\n').forEach(l=>{const m=l.match(/^## Sheet name: (.*)$/);if(m){if(name)tabs[name]=buf.join('\n');name=m[1];buf=[];}else buf.push(l);});tabs[name]=buf.join('\n');
const sheets=Object.keys(tabs).map(n=>({name:n,rows:parseCSV(tabs[n].trim()).map(r=>r.map(v=>(/^\d+(\.\d+)?$/.test(v)?Number(v):v)))}));
// Inventory (Uniware export) for the audit: FG + MM tabs, built from the order SKUs.
const INV_HEAD = ['Sku Code', 'Item Name', 'Shelf', 'Batch', 'Type', 'Available (ATP)', 'Batch Expiry', 'Vendor Batch Number'];
const dataTab = sheets.find(x => x.name.trim().toUpperCase() === 'DATA'), seenSku = {}, fg = [INV_HEAD];
(dataTab ? dataTab.rows.slice(1) : []).forEach(r => { const sku = String(r[5] || '').trim(); if (!sku || seenSku[sku]) return; seenSku[sku] = 1;
  const n = Object.keys(seenSku).length, shelf = 'OD_' + String(Math.ceil(n / 3)).padStart(2, '0');
  fg.push([sku, r[4], shelf, 'BA00' + (1700 + n), 'GOOD_INVENTORY', String(100 + n * 7), '31-07-2028', 'BD' + (500 + n)]);
  if (n % 4 === 0) fg.push([sku, r[4], shelf, 'BA00' + (1800 + n), 'GOOD_INVENTORY', String(20 + n), '31-01-2028', 'BD' + (600 + n)]); });
fg.push(['DTDG_FCW_BEST_70G', 'Bad row', 'OD_99', 'BA009999', 'BAD_INVENTORY', '9', '', '']);
const mm = [INV_HEAD.concat(['Image', 'Pendency on all channels']), ['DT_UMBRELLA', 'DERMATOUCH 2 Fold Umbrella', 'MM_04', 'BA001500', 'GOOD_INVENTORY', '823', '30-06-2040', 'DT_UMBRELLA', '', '0'],
  ['DT_DUFFLE_BAG', 'DERMATOUCH Duffle Bag', 'MM_05', 'BA000657', 'GOOD_INVENTORY', '340', '30-04-2050', 'DT_DUFFLE_BAG', '', '5']];
const env = makeEnv({ email: 'main@gmail.com', mod: { '1GVsrWS5Dy9Rrto14sUxX6AGMd0kmJieL43RsbHegALk': () => new Date(Date.now() - 5 * 3600e3) }, books: { '1Pz10Hhzkq4PMxvW58x1XHJGuXyXAJeWqs4mvU5Kg3rY': { name: 'Orders', sheets },
  '1GVsrWS5Dy9Rrto14sUxX6AGMd0kmJieL43RsbHegALk': { name: 'Inventory', sheets: [{ name: 'FG', rows: fg }, { name: 'MM', rows: mm }] } } });
env.DriveApp._Folder('ManifestsNew', 'root', '1lEARdb4zZYYvfSrBcezB_MZlXBb7WWWz');
env.DriveApp._Folder('PackProof', 'root', '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H');
env.DriveApp._Folder('OldPackProof', 'root', '1BYUgAle1KvALY7P1Puw_oaW1u1yjhS-Y');
env.DriveApp._Folder('Manifests', 'root', '1lYBPLSyTCgCdHoZhU6T2AUS6Kqk3H8wV');
load(env, __dirname + '/../apps-script/Code.gs');
let delay = 350, failNext = 0;
const shim = `<script>
window.google={script:{run:(function mk(s,f){return new Proxy({},{get:function(_,k){
 if(k==='withSuccessHandler')return function(h){return mk(h,f);};
 if(k==='withFailureHandler')return function(h){return mk(s,h);};
 return function(){var a=Array.prototype.slice.call(arguments);
  fetch('/gas',{method:'POST',body:JSON.stringify({fn:k,args:a})}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();})
  .then(function(j){if(j.__err){f&&f(new Error(j.__err));}else s&&s(j.v);},function(e){f&&f(e);});};}});})(null,null)}};
</script>`;
// Dev server: serves app/ at /n/ and runs the real apps-script/Code.gs on an in-memory
// Google mock at /api (the browser's script.google.com calls are routed here by tests).
http.createServer((req, res) => {
  if (req.url === '/api') {
    let b = ''; req.on('data', c => b += c); req.on('end', () => {
      const { fn, args } = JSON.parse(b);
      setTimeout(() => {
        if (failNext > 0 && fn === 'uploadPhoto') { failNext--; res.writeHead(500); res.end('boom'); return; }
        const out = env.doPost({ postData: { contents: b } });
        res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(out.getContent());
      }, fn === 'uploadPhoto' ? delay * 2 : delay);
    }); return;
  }
  if (req.url.startsWith('/n/')) {
    let f = req.url.slice(3).split('?')[0] || 'index.html';
    const path = __dirname + '/../app/' + f;
    if (f === 'config.js') { res.writeHead(200, {'content-type':'text/javascript'}); res.end("window.PACKPROOF_CONFIG={API_URL:'https://script.google.com/macros/s/TESTDEPLOY/exec'};"); return; }
    if (!fs.existsSync(path)) { res.writeHead(404); res.end(); return; }
    const ct = f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.png') ? 'image/png' : f.endsWith('.woff') ? 'font/woff' : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.webmanifest') ? 'application/manifest+json' : 'application/json';
    res.writeHead(200, { 'content-type': ct }); res.end(fs.readFileSync(path)); return;
  }
  if (req.url === '/') { res.writeHead(302, { location: '/n/' }); res.end(); return; }
  if (req.url === '/ctl') { let b=''; req.on('data',c=>b+=c); req.on('end',()=>{ const o=JSON.parse(b); if(o.delay!=null)delay=o.delay; if(o.failNext!=null)failNext=o.failNext; if(o.eval){ try{ res.end(JSON.stringify({v:vm.runInContext(o.eval,env)})); }catch(e){res.end(JSON.stringify({err:e.message}));} return;} res.end('{}'); }); return; }
  if (req.url === '/gas') {
    let b = ''; req.on('data', c => b += c); req.on('end', () => {
      const { fn, args } = JSON.parse(b);
      setTimeout(() => {
        if (failNext > 0 && fn === 'uploadPhoto') { failNext--; res.writeHead(500); res.end('boom'); return; }
        try { const v = env[fn].apply(null, args); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ v })); }
        catch (e) { res.writeHead(200); res.end(JSON.stringify({ __err: e.message })); }
      }, fn === 'uploadPhoto' ? delay * 2 : delay);
    }); return;
  }
  res.writeHead(404); res.end();
}).listen(8765, () => console.log('dev server on 8765'));
