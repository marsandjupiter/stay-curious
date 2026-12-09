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
2. **Answering (per question).** The `/api/chat` Cloudflare Pages Function finds the
   8 most relevant passages with keyword search, then sends them with the question
   to Claude (`claude-opus-5-5`), which writes the answer with links. The answer
   streams into the page as it is written.
3. **Fallback.** If the index has nothing that covers a question (or the crawl
   failed), Claude may also search and read pages on terralinda.srcs.org live,
   limited to that one website.

```
public/index.html              the chat page and parent tools (no build step)
public/school.js               attendance, contacts, counselors, grade links (edit me)
functions/api/chat.js          /api/chat on Cloudflare (streams the answer)
lib/chat.mjs                   prompt, retrieval and Claude call
lib/search.mjs                 keyword (BM25) search
scripts/crawl.mjs              website crawler (writes data/pages.json)
scripts/pack.mjs               bundles data/pages.json into the function
scripts/selftest.mjs           offline checks (npm test)
```

The crawl runs during the Cloudflare build, and its result is bundled into the
function, so nothing is read from disk while answering. The search index is
built once when the function starts, which keeps each question well inside the
free plan's 10 ms CPU limit per request.

## Parent tools

- **Saved students.** Parents add each child's name, grade (9 to 12) and,
  optionally, student ID. This is stored only in the parent's browser
  (localStorage). A family with several children switches between them from the
  button under the header.
- **Answers for their grade.** Each question sends just the grade and the
  counselor's name (never the child's name or ID). The server favors website
  passages about that grade (e.g. "sophomore", "Class of 2029") and asks Claude
  to focus on what applies to that grade.
- **Grade home screen.** Links and suggested questions for the grade, and the
  child's counselor, matched by last name.
- **Report absence.** Absent, arriving late or leaving early: the app writes the
  note (student, grade, ID, date, time, reason) and opens it in the parent's
  email app addressed to the attendance office, or calls the attendance line
  with a short script to read. Nothing is sent or stored by the server.
- **Contacts.** Attendance line, main office, counseling and the child's counselor.

All of these come from `public/school.js`. Update it when phone numbers,
counselor assignments (they change each school year) or links change, then
redeploy. Nothing else needs changing.

## Deploy to Cloudflare Pages (free)

You need: a free Cloudflare account (https://dash.cloudflare.com/sign-up), this
code in a GitHub repository, and an Anthropic API key from
https://console.anthropic.com/settings/keys (add a few dollars of credit).

1. In the Cloudflare dashboard, open **Workers & Pages**, click **Create**, pick
   the **Pages** tab, then **Import an existing Git repository**.
2. Connect your GitHub account and pick the repository (`stay-curious`), then
   **Begin setup**.
3. Fill in the build settings:
   - **Project name:** anything, e.g. `ask-tl` (your site becomes
     `ask-tl.pages.dev`)
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** `npm run build`
   - **Build output directory:** `public`
   - **Root directory (advanced):** `ask-tl`
4. Under **Environment variables (advanced)**, add `ANTHROPIC_API_KEY` with your
   key as the value, and click **Encrypt** so it is stored as a secret.
5. Click **Save and Deploy**. The build crawls the school website (1 to 3
   minutes), then the site goes live.

If you forgot the key in step 4: **Settings > Variables and Secrets > Add**,
type **Secret**, then **Deployments > ... > Retry deployment** on the latest one.

Every push to `main` redeploys automatically. Cloudflare's free plan allows 500
builds a month and 100,000 questions a day.

## Settings (Cloudflare variables)

Add these under **Settings > Variables and Secrets** in your Pages project.


| Variable | Required | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | yes | Your Anthropic API key. |
| `DEMO_PASSCODE` | no | If set, visitors must enter this code before asking. Recommended if you share the link widely, since every question uses your API credit. |
| `RATE_LIMIT_PER_HOUR` | no | Questions per visitor per hour (default 60). |
| `ASKTL_EFFORT` | no | `low` (default, fastest), `medium` or `high` (more thorough, slower). |
| `ASKTL_MODEL` | no | Claude model, default `claude-opus-5-5`. |
| `ASKTL_WEB_FALLBACK` | no | Set to `off` to never search the live site. |
| `MAX_PAGES` | no | Crawl limit (default 600). |
| `MAX_DOCS` | no | Linked documents to read (default 300). |

Changes to environment variables apply after the next deploy.

## Keeping the content current

The index is rebuilt on every deploy. To refresh it by hand: **Deployments**,
then **...** next to the latest deployment, then **Retry deployment**. The page
footer shows when the site was last indexed.

**Nightly refresh (optional).** The repository has a GitHub Action
(`.github/workflows/ask-tl-nightly-refresh.yml`) that rebuilds the site every
night at about 2 AM Pacific, once you give it a deploy hook:

1. In Cloudflare: your Pages project > **Settings > Builds > Deploy hooks >
   Add deploy hook**. Name it `nightly`, branch `main`, and copy the URL.
2. In GitHub: the repository > **Settings > Secrets and variables > Actions >
   New repository secret**. Name `ASKTL_DEPLOY_HOOK`, value: the URL.

The build log shows what was indexed, for example:
`Saved 140 pages and 85 document links` and
`60 with readable text, 12 scanned PDFs (read by Claude on demand), 13 listed by name only.`
"Listed by name only" means Word/Excel files or Google files that aren't public.

## Cost

Each question costs roughly 3 to 6 cents of API usage with the default settings
(more for long conversations or when the live-site search runs). Cloudflare's free
plan covers the hosting.

## Run locally

```bash
npm install
npm run crawl                         # builds data/pages.json
npm test                              # offline search checks, no API key needed
echo "ANTHROPIC_API_KEY=sk-ant-..." > .dev.vars
npm run dev                           # http://localhost:8788, in Cloudflare's runtime
```

## Notes

- This is an unofficial demo, not a school service. The page says so, and says
  answers can be wrong, so people check the linked page.
- The crawler identifies itself as `AskTL-SiteIndexer`, waits between requests and
  only reads public pages on terralinda.srcs.org.
