# upld.cldrck.com

**A small, self-hosted file uploader.** Drop a file, get a short link. No accounts, no fuss—just upload and share.

Think of it as *your own* pastebin-for-files: one page, one form, links like `yoursite.com/a/jUdsSp`. Great for quick sharing, internal tools, or when you’d rather not email that 200MB thing.

---

## What it does

- **Upload** — Pick a file (up to 500MB), hit upload. You get a 6-character link.
- **Share** — Send people `yoursite.com/a/abc123` for the file page, or `yoursite.com/d/abc123` for a direct download.
- **Protect** — Optional reCAPTCHA on upload and download to keep bots out.
- **Store** — Files on disk, metadata in SQLite. No external blob storage required.

Routes you care about:

| Path | What it does |
|------|----------------|
| `GET /` | Upload form |
| `POST /upload` or `POST /u` | Upload a file (body: `fileUpload`) |
| `GET /a/:id` | File page (link + download button) |
| `GET /d/:id` | Direct download (original filename in `Content-Disposition`) |

Legacy redirects: `/file/:id` and `/u/:id` → `/a/:id`.

---

## Run it

**Requirements:** Node.js, npm.

```bash
npm install
cp .env.example .env
# Edit .env: set APP_PORT and, if you want reCAPTCHA, RECAPTCHA_SITE_KEY + RECAPTCHA_SECRET_KEY
npm start
```

Server listens on `APP_PORT` (default 5000). Uploads go to `./uploads`, DB to `./db/uploader.db` (created on first run).

**With PM2:**

```bash
pm2 start ecosystem.config.js
```

---

## Config (.env)

| Variable | Purpose |
|----------|---------|
| `APP_PORT` | Port to listen on (default `5000`) |
| `RECAPTCHA_SITE_KEY` | reCAPTCHA v2 site key (optional) |
| `RECAPTCHA_SECRET_KEY` | reCAPTCHA secret (optional) |

If reCAPTCHA keys are missing, the app still runs; upload and download will respond with a 503 until you add them (or you can patch the code to allow unverified requests—your call).

---

## CLI

A small CLI for inspecting what's been uploaded—no need to crack open the SQLite file by hand.

```bash
# List the 50 most recent uploads (default)
npm run files

# Same thing, explicitly
node cli.js list

# Filter, paginate, sort
node cli.js list --limit 10 --offset 20 --search report --order asc

# Machine-readable
node cli.js list --json > uploads.json

# Full details for one upload (storage path, size, IP, user agent, timestamp)
node cli.js show jUdsSp
node cli.js show jUdsSp --json
```

The table view shows id, original name, size on disk, upload time, source IP, and whether the underlying file is still present in `./uploads` (helpful for spotting orphaned DB rows). `--search` matches against the short id, the original filename, and the stored filename.

NPM script shortcuts:

| Script | Equivalent |
|--------|------------|
| `npm run files` | `node cli.js` (defaults to `list`) |
| `npm run files:list` | `node cli.js list` |

Pass extra flags through npm with `--`, e.g. `npm run files -- list --limit 5 --json`.

---

## Tech stack

Express, Multer, SQLite3, EJS, cookie-parser, csurf (CSRF), nanoid for short IDs and storage filenames. Frontend: Materialize CSS, jQuery. reCAPTCHA v2 (invisible) for optional bot protection.

---

## License

ISC.

---

*Part of [Cold Rock Software](https://coldrocksoftware.com)*, created by Fred Orozco Diaz
