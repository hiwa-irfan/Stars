# How it's built

Plain HTML, CSS and JavaScript, with no framework. Change the files in `src/`, then run `python3 build.py`, which puts the finished files in the top folder. Never edit those.

| File | What it does |
|---|---|
| `src/model.js` | The rules: days, weeks, extra time, the pattern, and when reminders are due. Also used by the reminder service |
| `src/app.js` | The pages and everything you can tap |
| `src/reminders.js` | Turns reminders on and off, and tells the service what to send |
| `src/merge.js` | Joins the stars of two devices. For each star, habit and setting, the latest change wins |
| `src/google.js` | Google sign-in, the hidden file in Drive, and the calendar |
| `src/sw.js` | Keeps the app on the device and shows notifications |
| `helper/` | The reminder service, a Cloudflare Worker |

Stars are saved in the browser's own storage on every tap. Anything that can't be read is put aside, never written over.

## Tests

```
TZ=UTC node tests/test_helper.mjs
node tests/test_merge.js
python3 build.py && python3 tests/test_app.py && python3 tests/test_google.py
```

The last two need Playwright for Python. Both use made-up data.

## Your own copy

1. Put the files on GitHub Pages: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
2. For reminders, make a Cloudflare Worker from `helper/worker.js`, `helper/parts.js`, `helper/push.js` and `src/model.js`. It needs two Durable Object classes that use SQLite, `Device` (bound as `DEVICES`) and `Keys` (bound as `KEYS`), and a text variable `ORIGIN` with your site's origin, such as `https://your-name.github.io`.
3. Put the Worker's address in `src/config.js` and build again. Leave it empty for no reminders.

The service makes its own signing key for notifications and keeps it to itself.

## Google sign-in for your own copy

1. In the [Google Cloud console](https://console.cloud.google.com/), make a project and turn on the **Google Drive API** and the **Google Calendar API**.
2. Set up the sign-in screen with the audience **External**, and add the permissions `drive.appdata` and `calendar.app.created`. Publish it, or sign-ins end after a week.
3. Make a client of the type **Web application**. Under authorised redirect URIs, add your site's exact address, with the same capitals and the last slash.
4. In Cloudflare, give the Worker a text variable `APP` with that same address, a text variable `CLIENT_ID`, and a **secret** `CLIENT_SECRET`. Never put the secret in the code.
5. Set `path` in `src/config.js` and build again. The Google part of Settings shows up once the Worker has both.

## Fonts

Google Sans, Lalezar and Vazirmatn come with the app, so it works offline. All three are under the SIL Open Font License.
