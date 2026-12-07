# zeldain

Automatically tracks LinkedIn post stats (`numLikes`, `numComments`, `numImpressions`) in `data.json`, updates the LinkedIn post caption when stats change, and sends error notifications via Telegram.

## Local Setup

1. Install dependencies:

   ```bash
   bun install
   ```

2. Create `.env` from `.env.example` and fill in your credentials:

   ```bash
   cp .env.example .env
   ```

   Required variables:
   - `LINKEDIN_COOKIE`
   - `LINKEDIN_CSRF_TOKEN`
   - `TELEGRAM_BOT_TOKEN` (optional — skips Telegram alerts if omitted)
   - `TELEGRAM_CHAT_ID` (optional — skips Telegram alerts if omitted)

3. Run:

   ```bash
   bun run index.ts
   ```

## Extracting LinkedIn Credentials from cURL

When your LinkedIn session cookie expires, you can extract `LINKEDIN_COOKIE` and `LINKEDIN_CSRF_TOKEN` from browser DevTools:

1. Open DevTools → **Network**, find a `voyager/api/graphql` request, right-click → **Copy → Copy as cURL (bash)**.
2. Run the helper script:

   ```bash
   # Paste directly (then press Enter and Ctrl+D)
   bun run helper/extract-linkedin-env.ts

   # Or from a file / clipboard
   bun run helper/extract-linkedin-env.ts curl.txt
   xclip -o -selection clipboard | bun run helper/extract-linkedin-env.ts
   ```

3. Copy the printed values into `.env` or your GitHub Actions Secrets.

## GitHub Actions Deployment

The workflow in [.github/workflows/update-post.yml](.github/workflows/update-post.yml) runs on a 5-minute schedule (`*/5 * * * *`) and supports manual runs (`workflow_dispatch`).

- **State persistence**: Because GitHub Actions runners are ephemeral, the workflow commits and pushes `data.json` back to the repository (`chore: update data.json [skip ci]`) whenever stats change.
- **Logs**: All `console.log` / `console.error` output is captured in the GitHub Actions run logs, and the latest `data.json` is written to the run's Job Summary.

### Setup on GitHub

1. Push the repository to GitHub (`.gitignore` excludes `.env`, `app.log`, and `node_modules/`).
2. Go to **Settings → Secrets and variables → Actions → New repository secret** and add:
   - `LINKEDIN_COOKIE`
   - `LINKEDIN_CSRF_TOKEN`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`

   > **Note**: Paste the raw values **without** outer single quotes (`'...'`).

3. Open the **Actions** tab → **Update LinkedIn Post Stats** → **Run workflow** to test.
