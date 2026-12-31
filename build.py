"""Puts the app together: src/ goes to the top folder, which is what GitHub Pages serves.
Never edit the built files. Change src/ and run: python3 build.py"""
import hashlib, pathlib, re, shutil
R = pathlib.Path(__file__).parent; S = R / 'src'
helper = re.search(r"reminders: '([^']*)'", (S / 'config.js').read_text()).group(1)
files = sorted(str(p.relative_to(S)) for p in S.rglob('*') if p.is_file() and p.name != 'sw.js')
out = {f: (S / f).read_bytes() for f in files}
out['index.html'] = out['index.html'].replace(b' %HELPER%', (' ' + helper + ' https://www.googleapis.com https://oauth2.googleapis.com').encode() if helper else b'')
h = hashlib.sha256()
for f in files: h.update(f.encode() + out[f])
sw = (S / 'sw.js').read_text(); h.update(sw.encode())
out['sw.js'] = sw.replace('@@', h.hexdigest()[:10]).replace("'%FILES%'", ', '.join(repr(f) for f in files if f != 'index.html')).encode()
shutil.rmtree(R / 'fonts', ignore_errors=True)
for f, b in out.items(): (R / f).parent.mkdir(exist_ok=True); (R / f).write_bytes(b)
odd = [f for f in files if not f.endswith(('.js', '.css', '.html', '.png', '.woff2', '.webmanifest'))]
assert not odd, f'these don\'t belong in the app: {odd}'
assert sum(map(len, out.values())) < 1_500_000, 'the app is getting heavy'
print('built', h.hexdigest()[:10], len(out), 'files')
