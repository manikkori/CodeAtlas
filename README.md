# CodeAtlas

Interactive architecture maps and synchronized code walkthroughs for JavaScript/MERN projects.

## Architecture (Decoupled)

- `client/` — React (Vite, plain JavaScript, Tailwind CSS, React Router, Clerk) deployed on Vercel.
- `server/` — Express (ESM, plain JavaScript, Mongoose, `@clerk/express`) deployed on Render.

See [`RULES.md`](./RULES.md) for the master engineering rules and data contracts.

## Prerequisites

- Node.js 20+ (verified on Node 24)
- MongoDB Atlas connection string (`MONGODB_URI`)
- Clerk application keys (`pk_test_...` / `sk_test_...`)

## Environment Setup

1. Copy environment templates:
   - `server/.env.example` -> `server/.env`
   - `client/.env.example` -> `client/.env`
2. Fill in your Clerk keys, `MONGODB_URI`, `CLIENT_URL`, and `VITE_API_URL`.

## Run Scripts

From the repository root:

```bash
# Install dependencies in both server/ and client/
npm run install:all

# Start the Express API server (watch mode on port 5000)
npm run dev:server

# Start the Vite React client (in a second terminal, port 5173)
npm run dev:client

# Run server tests
npm run test:server

# Build client for production
npm run build:client
```

## Deployment

- **Frontend (`client/`)**: Deploy to Vercel with Root Directory set to `client`. Includes `client/vercel.json` for SPA route rewrites.
- **Backend (`server/`)**: Deploy to Render as a Web Service with Root Directory set to `server`. See [`server/README.md`](./server/README.md) for Render configuration and environment variables.
