# Jira Test Plan Generator

Enter a Jira issue ID to fetch the issue (read-only) and generate a test plan from `../Plan/TestPlan_Template.md` using Groq or a local Ollama model.

## Setup
Requires Node.js 20.12+ (uses the built-in `process.loadEnvFile` and `fetch`).

```bash
npm install
npm run build   # builds the React UI into src/frontend/dist
npm start       # http://localhost:3001
```

Dev mode (hot reload): `npm run dev:api` and `npm run dev:ui` (Vite proxies `/api` to port 3001).

## Configuration
The backend reads `../.env` (the `TestPlan_Agent` folder):

```
JIRA_URL=https://your-site.atlassian.net
JIRA_EMAIL=you@example.com
JIRA_API_TOKEN=...
GROQ_API_KEY=...            # optional; if set, Groq is the default provider
GROQ_MODEL=openai/gpt-oss-120b   # optional
OLLAMA_URL=http://localhost:11434    # optional
OLLAMA_MODEL=llama3.1                # optional
```

The server never stores settings. Values entered on the **Settings** page (typed, or loaded from a `.env` file via upload/paste) stay in the browser tab's memory only and are sent with each request. Blank fields fall back to the server's `.env` values (local only). Secrets set on the server are never returned to the browser.

## Deploy (Vercel)
```bash
npx vercel link --project ai-learning
npx vercel deploy --prod
```
- `api/index.js` exposes the Express app as a serverless function; `vercel.json` builds the UI and routes `/api/*` to it.
- No secrets are configured on Vercel. Each user loads their own `.env` on the Settings page.
- On Vercel, Jira/Ollama URLs must be `https://`. A local Ollama (`localhost`) is not reachable from Vercel, so use Groq there.
- The test plan template is bundled in `src/backend/template.js` (a copy of `../Plan/TestPlan_Template.md`). Update it if the template changes.

## Usage
1. **Settings**: load your `.env` (upload or paste) or type the values, then check the Jira connection and the LLM (Ollama or Groq).
2. **Main**: enter an issue key (e.g. `ABC-123`) and click **Generate**.

## Notes / limitations
- Jira is read via `GET /rest/api/2/issue/{key}`. Summary, description, type, status, priority, labels, components and text custom fields (e.g. Acceptance Criteria) go to the LLM.
- The LLM runs with temperature 0 and a fixed seed. Output can still vary a little between runs.
- The plan is shown as a formatted document. You can copy the Markdown or download it as a `.md` file.
