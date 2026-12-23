# Trade Journal (Convex edition)

React + Tailwind journal, Convex backend, Google login, MT5 EA that pushes closed trades.
The site only talks to Convex when you press **Sync** (and on first load). Trades are cached in your browser (IndexedDB).

## 1. Run it locally

```bash
npm install
npx convex dev          # first run: log in, creates a deployment, writes .env.local, deploys convex/
npm run dev:web         # in a second terminal -> http://localhost:5173
```
(`npm run dev` starts both together.) `npx convex dev` replaces the placeholder files in `convex/_generated/` with real ones.

## 2. Google login

1. Google Cloud Console -> APIs & Services -> Credentials -> **Create OAuth client ID** (Web application).
2. Authorized redirect URI: `https://<your-deployment>.convex.site/oauth/google/callback`
   (find the `.convex.site` URL in `.env.local` as `VITE_CONVEX_SITE_URL`, or on the Convex dashboard -> Settings).
3. Set env vars on Convex (dashboard -> Settings -> Environment Variables, or CLI):

```bash
npx convex env set AUTH_GOOGLE_CLIENT_ID     xxxx.apps.googleusercontent.com
npx convex env set AUTH_GOOGLE_CLIENT_SECRET xxxx
npx convex env set SITE_URL                  http://localhost:5173      # comma-separate more origins, e.g. add your Netlify URL
npx convex env set ALLOWED_EMAILS            you@gmail.com              # optional
```
If `ALLOWED_EMAILS` is not set, the **first** Google account to sign in becomes the owner and sign-ups then close.

## 3. Connect MT5

1. Open **Accounts** in the site, add an account. The API key is shown **once** (only its hash is stored). Lost it? Use the "New key" button.
2. Copy `mt5/TradeJournalSync.mq5` into `MQL5/Experts` (File -> Open Data Folder), compile in MetaEditor (F7).
3. MT5 -> Tools -> Options -> Expert Advisors -> tick *Allow WebRequest for listed URL* and add your **`https://<deployment>.convex.site`** URL.
   Being https on the default port, the `localhost` whitelist problem doesn't apply.
4. Attach the EA to any chart, paste the same URL and the API key, enable Algo Trading.
5. Closed trades are pushed within seconds; a heartbeat (default 5 min, `InpHeartbeatSec`, 0 = off) updates balance and open positions.
6. In the site press **Sync** to download what's new.

## 4. Deploy the website (Netlify)

1. Convex dashboard -> production deployment -> Settings -> **Deploy keys** -> create one.
2. Netlify: import the repo; add env var `CONVEX_DEPLOY_KEY`. `netlify.toml` already runs `npx convex deploy --cmd 'npm run build'`, which deploys the backend and builds the site with the right `VITE_CONVEX_URL`.
3. Production has separate env vars from dev: set the same `AUTH_GOOGLE_*`, `SITE_URL` (your Netlify URL), `ALLOWED_EMAILS` on the production deployment, and add the **production** `.convex.site/oauth/google/callback` to the Google client's redirect URIs.
4. Use the production `.convex.site` URL and a production-account key in the EA.

## Tests
`npm test` is not defined; run `npx vitest run` (backend, in-memory) and `npx tsc -p convex/tsconfig.json`.

## Honest notes
- Verified: backend logic via `convex-test`, type-check, production build, UI against a mock backend.
- **Not verified in my sandbox:** a real Convex deployment, real Google sign-in, and compiling/running the EA in MetaEditor. Expect to fix small things on first run; send me the error text.
- Partial closes of one position are merged into one trade. The EA sends a broker-offset rounded to 15 min, so trades right at a DST change may be off by an hour.
- `harness/` is a mock-backend UI test setup; safe to delete.
