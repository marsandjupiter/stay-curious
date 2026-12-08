# Ask TL: Terra Linda High School chatbot

A small web app that answers questions about Terra Linda High School using the
school website (https://terralinda.srcs.org/) as its only source. Answers are
short, complete, and link to the pages they came from.

**How it works**

1. **Indexing (at deploy time).** `scripts/crawl.mjs` starts at the home page and
   the site map, reads every page on terralinda.srcs.org (up to 600), strips menus
   and footers, and saves the text in `data/pages.json`. It also downloads the
   documents those pages link to or embed (PDFs, and Google Docs, Sheets and
   Slides that are shared publicly) and saves their text, so answers can include
   things like the actual bell times. PDFs that are scanned images (no text
   inside) are read by Claude directly when a question needs them.
2. **Answering (per question).** The `/api/chat` Netlify Function finds the
   8 most relevant passages with keyword search, then sends them with the question
   to Claude (`claude-opus-5-5`), which writes the answer with links. The answer
   streams into the page as it is written.
3. **Fallback.** If the index has nothing that covers a question (or the crawl
   failed), Claude may also search and read pages on terralinda.srcs.org live,
   limited to that one website.

```
public/index.html              the chat page (no build step)
netlify/functions/chat.mjs     POST /api/chat (streams the answer)
netlify/functions/refresh-index.mjs  optional nightly re-crawl
lib/chat.mjs                   prompt, retrieval and Claude call
lib/search.mjs                 keyword (BM25) search
scripts/crawl.mjs              website crawler
scripts/selftest.mjs           offline checks (npm test)
```

## Deploy to Netlify

You need: a free Netlify account, and an Anthropic API key from
https://console.anthropic.com/settings/keys (add a few dollars of credit).

### Option A: from your computer with the Netlify CLI (about 5 minutes)

Requires Node.js 20 or newer (https://nodejs.org).

```bash
cd ask-tl
npm install
npx netlify-cli login                 # opens the browser to sign in
npx netlify-cli init                  # choose "Create & configure a new site"
npx netlify-cli env:set ANTHROPIC_API_KEY sk-ant-...your key...
npx netlify-cli deploy --build --prod
```

The last command crawls the school website (1 to 3 minutes), then publishes the
site and prints its URL.

### Option B: from GitHub (re-deploys automatically when you push)

1. Put this folder in a GitHub repository.
2. In Netlify: **Add new site > Import an existing project**, pick the repository.
   If the app is in a subfolder (in `stay-curious` it's `ask-tl/`), set
   **Base directory** to `ask-tl`. Leave the other build settings empty: they
   come from `netlify.toml`.
3. Before the first deploy finishes, go to **Site configuration > Environment
   variables** and add `ANTHROPIC_API_KEY`. Then **Deploys > Trigger deploy**.

> Netlify Drop (drag and drop a folder) won't work: it doesn't run the build
> or the chat function.

## Settings (Netlify environment variables)

| Variable | Required | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | yes | Your Anthropic API key. |
| `DEMO_PASSCODE` | no | If set, visitors must enter this code before asking. Recommended if you share the link widely, since every question uses your API credit. |
| `RATE_LIMIT_PER_HOUR` | no | Questions per visitor per hour (default 60). |
| `ASKTL_EFFORT` | no | `low` (default, fastest), `medium` or `high` (more thorough, slower). |
| `ASKTL_MODEL` | no | Claude model, default `claude-opus-5-5`. |
| `ASKTL_WEB_FALLBACK` | no | Set to `off` to never search the live site. |
| `BUILD_HOOK_URL` | no | A Netlify build hook URL. If set, the site re-crawls the school website every night at about 2 AM Pacific. Create one under **Site configuration > Build & deploy > Build hooks**. |
| `MAX_PAGES` | no | Crawl limit (default 600). |
| `MAX_DOCS` | no | Linked documents to read (default 300). |

Changes to environment variables apply after the next deploy.

## Keeping the content current

The index is rebuilt on every deploy. To refresh it: trigger a deploy in Netlify
(**Deploys > Trigger deploy > Clear cache and deploy site**), or set
`BUILD_HOOK_URL` for the nightly refresh. The page footer shows when the site was
last indexed.

## Updating an existing deploy

- **Netlify CLI:** unzip the new version over your old folder (keep the
  `.netlify` folder, which links it to your site), then run `npm install` and
  `npx netlify-cli deploy --build --prod`.
- **GitHub:** replace the files in your repository with the new ones and push.
  Netlify redeploys on its own.

The build log shows what was indexed, for example:
`Saved 140 pages and 85 document links` and
`60 with readable text, 12 scanned PDFs (read by Claude on demand), 13 listed by name only.`
"Listed by name only" means Word/Excel files or Google files that aren't public.

## Cost

Each question costs roughly 3 to 6 cents of API usage with the default settings
(more for long conversations or when the live-site search runs). Netlify's free
plan covers the hosting for a demo.

## Run locally

```bash
npm install
npm run crawl                         # builds data/pages.json
npm test                              # offline search checks, no API key needed
npx netlify-cli dev                   # http://localhost:8888 (needs ANTHROPIC_API_KEY in your environment)
```

## Notes

- This is an unofficial demo, not a school service. The page says so, and says
  answers can be wrong, so people check the linked page.
- The crawler identifies itself as `AskTL-SiteIndexer`, waits between requests and
  only reads public pages on terralinda.srcs.org.
