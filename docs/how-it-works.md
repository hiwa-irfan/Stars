# How it's built

Plain HTML, CSS and JavaScript, with no framework. Change the files in `src/`, then run `python3 build.py`, which puts the finished files in the top folder. Never edit those.

| File | What it does |
|---|---|
| `src/model.js` | The rules: days, weeks, extra time, the pattern, and when reminders are due. Also used by the reminder service |
| `src/app.js` | The pages and everything you can tap |
| `src/reminders.js` | Turns reminders on and off, and tells the service what to send |
| `src/sw.js` | Keeps the app on the device and shows notifications |
| `helper/` | The reminder service, a Cloudflare Worker |

Stars are saved in the browser's own storage on every tap. Anything that can't be read is put aside, never written over.

## Tests

```
TZ=UTC node tests/test_helper.mjs
python3 build.py && python3 tests/test_app.py
```

The second needs Playwright for Python. Both use made-up data.

## Your own copy

1. Put the files on GitHub Pages: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
2. For reminders, make a Cloudflare Worker from `helper/worker.js`, `helper/parts.js`, `helper/push.js` and `src/model.js`. It needs two Durable Object classes that use SQLite, `Device` (bound as `DEVICES`) and `Keys` (bound as `KEYS`), and a text variable `ORIGIN` with your site's origin, such as `https://your-name.github.io`.
3. Put the Worker's address in `src/config.js` and build again. Leave it empty for no reminders.

There's no secret to set up. The service makes its own signing key and keeps it to itself.

## Fonts

Google Sans, Lalezar and Vazirmatn come with the app, so it works offline. All three are under the SIL Open Font License.
