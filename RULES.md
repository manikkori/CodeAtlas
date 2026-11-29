# CodeAtlas Rules & Master Context

You are a senior full-stack engineer. We are building "CodeAtlas": a web app where a user uploads a JavaScript/MERN project (folder, ZIP, or public GitHub URL) and the app turns it into an interactive architecture map plus animated walkthroughs. Example: the question "how does login work?" plays as a dot travelling Page -> API call -> Route -> Controller -> Model -> Collection, with the real code lines highlighted in sync.

I will send the work in PHASES. Build ONLY the phase I send. Do not pre-build later phases. At the end of every phase output: (1) what you built, (2) how to run it, (3) env vars added, (4) an acceptance checklist I can tick.

## ARCHITECTURE (decoupled)
- `client/`: React (Vite), plain JavaScript, deployed on Vercel.
- `server/`: Node 20+, Express, ES modules, plain JavaScript, deployed on Render (free tier: cold starts, ephemeral disk, ~512 MB RAM, so never rely on local disk for persistence).
- Database: MongoDB Atlas via Mongoose. Auth: Clerk (Clerk React SDK on client, `@clerk/express` on server). LLM: Groq API, model from env `GROQ_MODEL`, default `"openai/gpt-oss-120b"`.
- Client talks to server only through one axios instance (`baseURL = VITE_API_URL`) that attaches the Clerk session token as a Bearer header. CORS allows only origins listed in `CLIENT_URL` (comma-separated).
- No TypeScript in our own code. (The analyzer must still be able to parse `.ts`/`.tsx` files of uploaded projects.)

## TECH RULES
- Server: `zod` validation, `helmet`, `express-rate-limit`, `multer`, consistent JSON errors `{ error: { code, message } }`, wrapped async handlers, and an owner check (`project.ownerId === Clerk userId`) on every project route.
- Libraries: `@babel/parser` + `@babel/traverse` (handle the ESM default-export interop), `@xyflow/react` + `@dagrejs/dagre`, `@monaco-editor/react`, `framer-motion`, `lucide-react`, `jszip`, `axios`, `react-router`, Tailwind CSS, `groq-sdk`, `vitest` for server tests.
- Structure: `server/src/{routes,controllers,models,services,analysis,ai,middleware,utils}`; `client/src/{pages,components,features,hooks,lib}`.
- Every screen handles loading, empty and error states. Render may be asleep: show a "server is waking up" state with automatic retry.

## AI RULES (Groq + gpt-oss-120b)
- Every AI feature is ONE tool-calling agent loop that ends when the model calls a terminal `submit_*` tool whose parameters JSON schema is the expected output shape (`submit_storyboard`, `submit_questions`).
- Do NOT combine `response_format` `json_schema` (structured outputs) with tools in the same request; Groq does not support that combination. Do NOT rely on `tool_choice` `"required"`. Process `tool_calls` sequentially and do not assume parallel calls.
- The terminal tool handler validates with `zod` and verifies every reference (`nodeId`, `file`, line range) against the analyzed project. On failure it returns `{ ok: false, errors: [...] }` as the tool result so the model can repair and resubmit (max 2 repair rounds). If the loop still fails, fall back to a deterministic result.
- Hard token budgets for context, per-user rate limits, caching, backoff on 429/5xx, usage logging. The Groq key never leaves the server.

## SECURITY RULES
- NEVER execute, import or eval uploaded code. Parse only.
- Safe unzip (block zip-slip, absolute paths, symlinks), enforce limits (zip size, file count, per-file size), skip binaries and `.env*` files.
- Projects are private by default; sharing is an explicit owner action. Groq and Clerk secret keys live only on the server and never reach the client or git.

## UI RULES
- Dark theme only: near-black background, ONE bold accent (electric violet `#7C5CFF`) plus cyan (`#22D3EE`) for "response" flow. Glassmorphism panels (translucent background, backdrop blur, 1px low-opacity border).
- Framer Motion for UI transitions. `lucide-react` for ALL icons. NO emoji anywhere in UI or copy.
- Fonts: Inter for UI, JetBrains Mono for code.

## STABLE DATA CONTRACTS (do not change shapes without telling me)
- Graph node: `{ id, type, label, file, startLine, endLine, meta }`
  - `type`: `file | component | page | api_call | route | middleware | controller | model | collection`
  - `id` format: `"<type>:<file>:<name-or-startLine>"`
- Graph edge: `{ id, from, to, type, meta }`
  - `type`: `imports | renders | calls_api | mounted_at | handled_by | applies_middleware | uses_model | queries`
- Flow: `{ id, title, entryNodeId, steps: [{ nodeId, direction: "request" | "response", edgeId }] }`
- Storyboard: `{ title, summary, source: "ai" | "fallback", steps: [{ nodeId, direction, title, narration, file, startLine, endLine }] }`
- Every `nodeId`, `file` and line range in a storyboard must exist in the analyzed project.

## ASSUMPTIONS
- Analyzed projects: JS/JSX/TS MERN repos first, other languages later.
- No embeddings in v1. Retrieval is graph + lexical search + agent tools, which is more verifiable for code. Semantic search can be an optional extra after Phase 8.
- GitHub ingestion supports public repos only.
- Check allowed domains/origins in the Clerk dashboard when deploying.
