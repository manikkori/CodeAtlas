# CodeAtlas Server

Express ES module API backend for CodeAtlas.

## Local Development

1. Copy `.env.example` to `.env` and fill in values.
2. Install dependencies and start:

```bash
npm install
npm run dev
```

Run tests:

```bash
npm test
```

## Render Deployment

Create a **Web Service** on Render pointing to this repository with **Root Directory** set to `server`:

- **Environment**: `Node` (Node 20+)
- **Build Command**: `npm install`
- **Start Command**: `node src/server.js`
- **Health Check Path**: `/api/health`

### Required Environment Variables

| Variable | Description | Example |
| --- | --- | --- |
| `PORT` | Port injected by Render (defaults to `5000` locally) | `10000` |
| `NODE_ENV` | Set to `production` on Render | `production` |
| `MONGODB_URI` | MongoDB Atlas connection string | `mongodb+srv://...` |
| `CLIENT_URL` | Comma-separated allowed Vercel frontend origins | `https://codeatlas.vercel.app` |
| `CLERK_PUBLISHABLE_KEY` | Clerk Publishable Key (`pk_live_...` or `pk_test_...`) | `pk_test_...` |
| `CLERK_SECRET_KEY` | Clerk Secret Key (`sk_live_...` or `sk_test_...`) | `sk_test_...` |
| `GROQ_API_KEY` | Groq API key for AI storyboard Q&A | `gsk_...` |
| `GROQ_MODEL` | Groq model identifier (defaults to `openai/gpt-oss-120b`) | `openai/gpt-oss-120b` |

> Note: Render free-tier services sleep after inactivity. The client automatically shows a "Server is waking up" banner and retries timed-out requests.

### Troubleshooting

- **`Error: Cannot find module '/opt/render/project/src/src/server.js'`**: Render is running from the repository root instead of `server/`. Set **Root Directory** to `server` in Render **Settings -> Build & Deploy** (or set Build Command to `npm --prefix server install` and Start Command to `node server/src/server.js`).
