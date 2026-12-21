// Serves out/Index.html with a google.script.run shim that calls the real
// Code.gs (running on the in-memory GAS mock) over HTTP.
const http = require('http'), fs = require('fs'), vm = require('vm');
const { makeEnv, load } = require('./gasmock');
const raw = fs.readFileSync(process.argv[2] || process.env.ORDER_EXPORT, 'utf8');
function parseCSV(text){const rows=[];let row=[],cur='',q=false;for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;}else if(c==='"')q=true;else if(c===','){row.push(cur);cur='';}else if(c==='\n'){row.push(cur);rows.push(row);row=[];cur='';}else if(c!=='\r')cur+=c;}if(cur||row.length){row.push(cur);rows.push(row);}return rows;}
const tabs={};let name=null,buf=[];raw.split('\n').forEach(l=>{const m=l.match(/^## Sheet name: (.*)$/);if(m){if(name)tabs[name]=buf.join('\n');name=m[1];buf=[];}else buf.push(l);});tabs[name]=buf.join('\n');
const sheets=Object.keys(tabs).map(n=>({name:n,rows:parseCSV(tabs[n].trim()).map(r=>r.map(v=>(/^\d+(\.\d+)?$/.test(v)?Number(v):v)))}));
const env = makeEnv({ email: 'main@gmail.com', books: { '1Pz10Hhzkq4PMxvW58x1XHJGuXyXAJeWqs4mvU5Kg3rY': { name: 'Orders', sheets } } });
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
