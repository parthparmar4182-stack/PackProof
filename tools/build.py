#!/usr/bin/env python3
"""PackProof build: src/  ->  app/index.html  (one self-contained file).

    python3 tools/build.py

- CSS files are joined in src/styles/ORDER.txt order
- JS modules are joined in src/js/ORDER.txt order, inside one IIFE
- Logo masks (src/assets/logo/*.b64), apps-script/Relay.gs and the product
  master (src/data/products.json) are embedded
No npm / no bundler needed — only Python 3.
"""
import os, sys, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(*p):
    with open(os.path.join(ROOT, *p), encoding='utf-8') as f: return f.read()
def order(folder):
    return [l.strip() for l in rd('src', folder, 'ORDER.txt').splitlines() if l.strip() and not l.startswith('#')]

css = '\n'.join(rd('src', 'styles', n).rstrip('\n') for n in order('styles'))
js = '\n'.join(rd('src', 'js', n).rstrip('\n') for n in order('js'))
html = rd('src', 'index.template.html').replace('{{CSS}}', css).replace('{{JS}}', js)
html = (html.replace('{{WORD_B64}}', rd('src', 'assets', 'logo', 'word.b64').strip())
            .replace('{{TAG_B64}}', rd('src', 'assets', 'logo', 'tag.b64').strip())
            .replace('{{RELAY_SRC}}', rd('apps-script', 'Relay.gs').replace('</script', '<\\/script'))
            .replace('{{PRODUCTS_JSON}}', json.dumps(json.loads(rd('src', 'data', 'products.json')), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')))
left = [k for k in ('{{CSS}}', '{{JS}}', '{{WORD_B64}}', '{{TAG_B64}}', '{{RELAY_SRC}}', '{{PRODUCTS_JSON}}') if k in html]
if left: sys.exit('Unfilled placeholders: %s' % left)
out = os.path.join(ROOT, 'app', 'index.html')
with open(out, 'w', encoding='utf-8') as f: f.write(html)
print('built %s  (%d KB, %d JS modules)' % (os.path.relpath(out, ROOT), len(html.encode()) // 1024, len(order('js'))))
