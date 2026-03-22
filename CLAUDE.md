# CLAUDE.md — Conek AI Platform

## What is this project?

Conek AI Platform is an enterprise AI demo platform. It showcases RAG knowledge bases, AI agents, and chat channel integration (Telegram/WhatsApp) to potential enterprise clients in Singapore. This is NOT a SaaS product — it's a demo/proof-of-concept platform for an AI solutions service company.

The full architecture document is at `docs/architecture.md`. Read it before starting any significant work.

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript strict)
- **Styling:** Tailwind CSS v4 + shadcn/ui
- **Database:** Supabase (PostgreSQL + pgvector + Auth + Storage)
- **LLM:** Vercel AI SDK — supports Anthropic Claude, OpenAI, or any OpenAI-compatible endpoint (DeepSeek, Ollama, Groq, etc.) — controlled via `LLM_PROVIDER` env var
- **Embeddings:** Gemini Embedding 2 (`gemini-embedding-2-preview`, 1536 dims via Matryoshka)
- **Observability:** Langfuse (`langfuse` JS SDK)
- **Deployment:** Vercel (frontend), Docker on cloud VM (backend processor)
- **Chat channels:** Telegram Bot API (first), designed for multi-channel extension

## Project Structure

```
conek-platform/
├── apps/
│   └── web/                      # Next.js app → Vercel
│       ├── app/
│       │   ├── (auth)/           # Login, register pages
│       │   ├── (dashboard)/      # Authenticated app pages
│       │   │   ├── knowledge/    # Knowledge base CRUD + document management
│       │   │   ├── chat/         # Chat interface (RAG + Agent)
│       │   │   ├── agent/        # Agent task interface
│       │   │   └── settings/     # User, group, admin settings
│       │   └── api/
│       │       ├── chat/         # POST — streaming chat (Vercel AI SDK)
│       │       ├── webhooks/     # Telegram/WhatsApp webhook receivers
│       │       └── process/      # Proxy to cloud backend
│       ├── components/
│       │   ├── ui/               # shadcn/ui (DO NOT edit manually)
│       │   ├── chat/             # Chat bubble, input, citations panel
│       │   ├── knowledge/        # Upload dropzone, doc list, knowledge cards
│       │   └── layout/           # Sidebar, header, navigation
│       ├── lib/
│       │   ├── supabase/         # Client, server client, session helpers
│       │   ├── ai/               # LLM provider abstraction (getLLM()), embedding interfaces, prompts
│       │   ├── channels/         # Messaging abstraction (ChannelAdapter interface)
│       │   └── langfuse/         # Trace wrapper helpers
│       ├── types/                # Shared TypeScript types
│       └── package.json
│
├── services/
│   └── processor/                # Cloud backend — TypeScript + Fastify
│       ├── src/
│       │   ├── index.ts          # Fastify server entrypoint
│       │   ├── plugins/          # auth (API key verification)
│       │   ├── routes/           # health, process, agent, status
│       │   ├── processors/       # FileProcessor interface + chunkText()
│       │   ├── embeddings/       # EmbeddingProvider interface
│       │   └── agents/           # AgentOrchestrator, AgentTool interfaces
│       ├── Dockerfile
│       ├── Makefile
│       └── package.json
│
├── supabase/
│   ├── migrations/               # Numbered SQL migration files
│   └── seed.sql                  # Demo data for presentations
│
├── docs/
│   └── architecture.md           # Full architecture document
│
├── .env.local.example            # Environment variable template
├── CLAUDE.md                     # This file
└── README.md
```

## Coding Conventions

### TypeScript
- Strict mode enabled (`"strict": true` in tsconfig)
- Use `interface` over `type` for object shapes
- Explicit return types on all exported functions
- No `any` — use `unknown` + type guards when needed
- Barrel exports via `index.ts` per module folder

### File Naming
- Components: `PascalCase.tsx` (e.g., `ChatMessage.tsx`)
- Utilities/hooks: `camelCase.ts` (e.g., `useChat.ts`)
- API routes: `route.ts` (Next.js convention)
- Types: `camelCase.types.ts` or in `types/` folder

### React / Next.js
- Server Components by default. Add `'use client'` only when needed (hooks, event handlers, browser APIs)
- Use `loading.tsx` and `error.tsx` per route for loading/error states
- Data fetching: server components with Supabase server client, or React Query for client-side
- Forms: React Hook Form + Zod validation
- **Next.js 16 breaking change:** `middleware.ts` is renamed to `proxy.ts`, export function must be named `proxy` (not `middleware`)

### Styling
- Tailwind utility classes first
- shadcn/ui components for all standard UI elements
- Custom components extend shadcn/ui, never rewrite from scratch
- Design: clean, professional, enterprise-appropriate. NOT startup flashy
- Color palette: neutral grays + one accent color (teal or blue)
- Dark mode support from day 1 (shadcn/ui handles this)

### API Routes (Next.js)
- Streaming responses: use Vercel AI SDK `streamText()` for chat
- Non-streaming: return `NextResponse.json()`
- Auth check at start of every route: verify Supabase session
- Error handling: try/catch with proper HTTP status codes

### Fastify (services/processor)
- Use `@fastify/type-provider-typebox` + `@sinclair/typebox` for all route schemas — types are derived from schemas, no duplication
- All routes are plugins (`FastifyPluginAsyncTypebox`)
- Auth via `verifyApiKey` decorator (defined in `plugins/auth.ts`)
- ESM module (`"type": "module"` in package.json), `tsx watch` for dev, `tsc` + `node dist/` for production

## Architecture Decisions (DO NOT change without discussion)

### 1. Permission Model
Users → Groups → Knowledges → Documents → Chunks. All access controlled via Supabase RLS. Application code NEVER manually filters by permission — the database handles it. See `docs/architecture.md` Section 4 for full schema.

### 2. Abstraction Layers
Every external service has an abstraction interface. This is non-negotiable:

```typescript
// LLM — swap providers via LLM_PROVIDER env var, no code changes
import { getLLM } from "@/lib/ai";
const model = getLLM(); // returns LanguageModel for Vercel AI SDK

// Embedding — swap Gemini/OpenAI/BGE without touching business logic
interface EmbeddingProvider {
  embed(input: string | Buffer, type: 'text' | 'image' | 'pdf'): Promise<number[]>;
  readonly dimensions: number;
  readonly provider: string;
}

// Storage — swap Supabase/S3/MinIO
interface StorageProvider {
  upload(file: Buffer, path: string, contentType: string): Promise<string>;
  download(path: string): Promise<Buffer>;
  getSignedUrl(path: string, expiresIn: number): Promise<string>;
  delete(path: string): Promise<void>;
}

// Chat Channel — swap Telegram/WhatsApp/Slack
interface ChannelAdapter {
  readonly channel: string;
  parseIncoming(raw: unknown): IncomingMessage;
  formatOutgoing(response: AIResponse): OutgoingMessage;
  sendMessage(channelId: string, message: OutgoingMessage): Promise<void>;
}
```

### 3. Hybrid Deployment
- **Vercel** handles: UI, auth, chat streaming, webhooks, light API routes
- **Cloud backend** handles: file parsing, chunking, embedding generation, agent execution, background jobs
- Both connect to the **same Supabase** instance
- Communication via REST API (upgrade to queue later if needed)

### 4. Vector Search
- Supabase pgvector with `vector(1536)` columns (Gemini Embedding 2 at 1536 dims via Matryoshka)
- IVFFlat index with cosine similarity
- Always filter by permission scope: `WHERE document_id IN (accessible_doc_ids)`
- RLS handles this automatically — just query normally

### 5. LLM Integration
- Vercel AI SDK for all LLM calls (streaming, tool use)
- Provider selected via `LLM_PROVIDER` env var — no code changes needed to switch models
- Supported: `anthropic` (Claude), `openai` (GPT), `openai-compatible` (DeepSeek, Ollama, Groq, Azure, etc.)
- Use `getLLM()` from `lib/ai` — never instantiate provider directly in route handlers
- Wrap every LLM call with Langfuse tracing
- System prompts stored in `lib/ai/prompts/` as template strings

### 6. File Processing Pipeline
```
Upload → Supabase Storage → Trigger cloud backend (Fastify) →
Parse (PDF/DOCX/TXT) → Chunk (with overlap) → Embed (Gemini) →
Store chunks + vectors in pgvector → Update document status to 'ready'
```

## Environment Variables

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=     # "Publishable" key — safe for browser
SUPABASE_SERVICE_ROLE_KEY=         # "Secret" key — server only, bypasses RLS

# LLM — choose one provider
LLM_PROVIDER=anthropic             # anthropic | openai | openai-compatible
LLM_MODEL=claude-sonnet-4-5        # model name for the chosen provider
ANTHROPIC_API_KEY=                 # required if LLM_PROVIDER=anthropic
OPENAI_API_KEY=                    # required if LLM_PROVIDER=openai
LLM_BASE_URL=                      # required if LLM_PROVIDER=openai-compatible
LLM_API_KEY=                       # required if LLM_PROVIDER=openai-compatible

# Embeddings
GOOGLE_AI_API_KEY=                 # For Gemini Embedding 2

# Langfuse
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
NEXT_PUBLIC_LANGFUSE_HOST=https://cloud.langfuse.com

# Telegram
TELEGRAM_BOT_TOKEN=

# Cloud Backend
PROCESSOR_API_URL=                 # URL of the Fastify processing backend
PROCESSOR_API_KEY=                 # Shared secret for auth

# App
NEXT_PUBLIC_APP_URL=               # https://your-app.vercel.app
```

## Build Order (follow this sequence)

### Phase 1: Skeleton ✅ DONE
1. Init Next.js + Tailwind + shadcn/ui
2. Supabase project + schema migrations + RLS policies
3. Auth flow (login/register with Supabase Auth)
4. Dashboard layout (sidebar, navigation, responsive)
5. Deploy to Vercel (should be live and accessible)
6. Basic Langfuse integration
7. Cloud backend skeleton (Fastify + health check)

### Phase 2: RAG Knowledge Base ✅ DONE
1. Knowledge CRUD pages
2. Document upload → Supabase Storage
3. Cloud backend: parse → chunk → embed → pgvector
4. Chat page with streaming (Vercel AI SDK)
5. RAG retrieval with citations
6. Permission-filtered search

### Phase 3: AI Agent (Week 23/Mar)
1. Agent orchestrator
2. Tool registry + implementations
3. Human-in-the-loop UI
4. Agent conversation view

### Phase 4: Telegram (Week 30/Mar)
1. Bot setup + webhook
2. Messaging abstraction layer
3. TelegramAdapter
4. Connect to RAG + Agent modules

## Common Commands

```bash
# Development
cd apps/web && npm run dev              # Next.js dev server (http://localhost:3000)
cd services/processor && npm run dev   # Fastify dev server (http://localhost:8000)

# Type checking
cd apps/web && npx tsc --noEmit
cd services/processor && npm run typecheck

# Database
npx supabase db push                   # Apply migrations
npx supabase db reset                  # Reset + re-seed

# Deployment
git push origin main                   # Auto-deploy to Vercel via GitHub integration

# Docker (processor)
cd services/processor && make docker-build && make docker-run

# Linting
cd apps/web && npm run lint
```

## Important Notes

- This is a demo platform, not a production SaaS. Optimize for impressiveness and reliability, not scale.
- Every UI should look professional enough to show an enterprise CTO.
- When in doubt about a design decision, check `docs/architecture.md` or ask.
- Never hardcode API keys or secrets. Always use environment variables.
- All text content in English (UI language for SG market).
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` = "Publishable" key (safe for browser). `SUPABASE_SERVICE_ROLE_KEY` = "Secret" key (server only, never expose).
