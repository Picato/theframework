# Conek AI Platform — Architecture Document

**Version:** 1.0
**Date:** 2026-03-22
**Status:** Approved for build

---

## 1. Overview

Conek AI Platform is a unified AI solutions demo platform designed to showcase enterprise AI capabilities to potential clients in Singapore. The platform consists of three modules delivered as a single web application, with multi-channel chat integration.

**Modules:**
1. RAG Knowledge Base — upload docs, vector search, chat with citations
2. AI Agent with Tools — autonomous actions, tool calling, human-in-the-loop
3. Telegram Chat Integration — connect modules 1+2 to messaging channels

**Design priorities (ranked):**
1. Professional look and feel
2. Fast, real-time responses
3. Feature completeness
4. Easy to customize per client

---

## 2. Tech Stack Summary

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | Next.js + Tailwind + shadcn/ui | Web UI, auth flow, chat streaming |
| Deployment (frontend) | Vercel | Auto-deploy, shareable demo links |
| Database | Supabase (PostgreSQL) | Users, groups, knowledges, documents, chat history |
| Vector Store | Supabase pgvector | Document chunk embeddings, similarity search |
| Auth | Supabase Auth | Email, OAuth, magic link, session management |
| File Storage | Supabase Storage | Document uploads (RLS integrated) |
| Backend (heavy processing) | Cloud VM (AWS/GCP/DO) | File parsing, chunking, embeddings, agent execution |
| LLM | Claude API (via Vercel AI SDK) | Chat, reasoning, agent decisions |
| Embeddings | Gemini Embedding 2 | Multimodal embeddings (text, image, PDF) |
| LLM Observability | Langfuse Cloud | Prompt tracing, cost tracking, quality monitoring |
| Chat Channel | Telegram Bot API | External messaging integration |

---

## 3. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        USERS                                │
│  Telegram  │  WhatsApp  │  Slack/Teams  │  Web UI (Next.js) │
└─────┬──────┴─────┬──────┴──────┬────────┴────────┬──────────┘
      │            │             │                  │
      ▼            ▼             ▼                  ▼
┌─────────────────────────────────────────────────────────────┐
│              MESSAGING ABSTRACTION LAYER                    │
│         Channel adapters + webhook handlers                 │
│         (normalize input/output across channels)            │
└──────────────────────────┬──────────────────────────────────┘
                           │
      ┌────────────────────┼────────────────────┐
      ▼                    ▼                    ▼
┌──────────┐    ┌──────────────────┐    ┌──────────────┐
│  VERCEL  │◄──►│  CLOUD BACKEND   │    │   LANGFUSE   │
│          │    │                  │    │              │
│ Next.js  │    │ File parsing     │    │ Trace logs   │
│ Chat UI  │    │ Chunking         │    │ Cost track   │
│ Stream   │    │ Embeddings       │    │ Prompt QA    │
│ Auth     │    │ Agent engine     │    │              │
│ Webhooks │    │ Background jobs  │    │              │
└────┬─────┘    └───────┬──────────┘    └──────────────┘
     │                  │
     ▼                  ▼
┌─────────────────────────────────────────────────────────────┐
│                    SHARED SERVICES                          │
│                                                             │
│  ┌──────────────┐  ┌────────────┐  ┌──────────────────────┐ │
│  │  Supabase    │  │ Claude API │  │ Gemini Embedding 2   │ │
│  │  DB + Auth   │  │ (LLM)      │  │ (multimodal vectors) │ │
│  │  Storage     │  │            │  │                      │ │
│  │  pgvector    │  │            │  │                      │ │
│  └──────────────┘  └────────────┘  └──────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. Data Model — Permission System

### Entities and Relationships

```
users ◄──► user_groups ──► groups
                              │
                              ▼
                        knowledge_groups
                              │
                              ▼
                          knowledges
                              │
                              ▼
                      document_knowledges
                              │
                              ▼
                          documents ──► document_chunks (with embeddings)
```

**Rules:**
- User belongs to many Groups (many-to-many via user_groups)
- Group has access to many Knowledges (many-to-many via knowledge_groups)
- Document belongs to many Knowledges (many-to-many via document_knowledges)
- Document is chunked into document_chunks with vector embeddings
- Access is read-only: if user's group has access to a knowledge, they can read all documents in it
- Any user in an access group can upload documents to that knowledge

### Database Schema

```sql
-- Core entities
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  role TEXT DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE knowledges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename TEXT NOT NULL,
  content_type TEXT,
  file_path TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'error')),
  uploaded_by UUID REFERENCES users(id),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Junction tables
CREATE TABLE user_groups (
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (user_id, group_id)
);

CREATE TABLE knowledge_groups (
  knowledge_id UUID REFERENCES knowledges(id) ON DELETE CASCADE,
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (knowledge_id, group_id)
);

CREATE TABLE document_knowledges (
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
  knowledge_id UUID REFERENCES knowledges(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (document_id, knowledge_id)
);

-- Vector store
CREATE TABLE document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  embedding VECTOR(1536),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_chunks_embedding ON document_chunks
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

CREATE INDEX idx_chunks_document ON document_chunks(document_id);
```

### Row Level Security (RLS)

```sql
-- Users can only see chunks from documents they have access to
CREATE POLICY "Users see permitted chunks" ON document_chunks FOR SELECT USING (
  document_id IN (
    SELECT dk.document_id
    FROM document_knowledges dk
    JOIN knowledge_groups kg ON dk.knowledge_id = kg.knowledge_id
    JOIN user_groups ug ON kg.group_id = ug.group_id
    WHERE ug.user_id = auth.uid()
  )
);

-- Users can only see documents they have access to
CREATE POLICY "Users see permitted documents" ON documents FOR SELECT USING (
  id IN (
    SELECT dk.document_id
    FROM document_knowledges dk
    JOIN knowledge_groups kg ON dk.knowledge_id = kg.knowledge_id
    JOIN user_groups ug ON kg.group_id = ug.group_id
    WHERE ug.user_id = auth.uid()
  )
);
```

---

## 5. Access Flow — Search/Chat Query

```
User sends query
       │
       ▼
Resolve user's groups ──────── user_groups table
       │
       ▼
Resolve accessible knowledges ── knowledge_groups table
       │
       ▼
Resolve accessible documents ──── document_knowledges table
       │
       ▼
Vector search with scope filter ── pgvector WHERE document_id IN (...)
       │
       ▼
Pass retrieved chunks as context to Claude API
       │
       ▼
Stream response with citations back to user
```

Note: With Supabase RLS, steps 1-4 are handled automatically by the database. Application code simply runs the vector search query — RLS filters results based on auth.uid().

---

## 6. Module Architecture

### Module 1: RAG Knowledge Base

```
Upload flow:
  Web UI → Supabase Storage (file) → Cloud Backend (parse + chunk + embed) → pgvector

Chat flow:
  User query → Vercel (stream) → vector search (pgvector) → Claude API (with context) → response with citations
```

**Key components:**
- Document uploader (drag-and-drop, multi-file)
- Knowledge base manager (create, assign groups, add documents)
- Chat interface with streaming responses
- Citations panel (show source document, page, chunk)

### Module 2: AI Agent with Tools

```
User request → Agent Orchestrator → Plan → Execute tools → Human approval (if needed) → Response
```

**Available tools (extensible):**
- search_knowledge: query RAG knowledge base
- query_database: structured data lookup
- send_notification: alert relevant users
- create_summary: generate report from multiple sources
- external_api: call client-specific APIs

**Human-in-the-loop:**
- Agent proposes action → User approves/rejects → Agent executes
- Configurable: which actions need approval

### Module 3: Telegram Chat Integration

```
Telegram webhook → Vercel API route → Messaging Abstraction → Agent/RAG → Response → Telegram API
```

**Messaging Abstraction Layer interface:**
```typescript
interface ChannelAdapter {
  parseIncoming(raw: any): Message;
  formatOutgoing(response: AIResponse): any;
  sendMessage(channelId: string, message: any): Promise<void>;
}

// Implementations:
class TelegramAdapter implements ChannelAdapter { ... }
class WhatsAppAdapter implements ChannelAdapter { ... }  // future
class SlackAdapter implements ChannelAdapter { ... }      // future
```

---

## 7. Abstraction Layers (Swap-Ready Design)

### Embedding Provider Abstraction

```typescript
interface EmbeddingProvider {
  embed(input: string | Buffer, type: 'text' | 'image' | 'pdf'): Promise<number[]>;
  dimensions: number;
}

class GeminiEmbedding implements EmbeddingProvider { ... }  // primary
class OpenAIEmbedding implements EmbeddingProvider { ... }  // fallback
```

### Storage Provider Abstraction

```typescript
interface StorageProvider {
  upload(file: Buffer, path: string): Promise<string>;
  download(path: string): Promise<Buffer>;
  getSignedUrl(path: string, expiresIn: number): Promise<string>;
  delete(path: string): Promise<void>;
}

class SupabaseStorage implements StorageProvider { ... }  // demo
class S3Storage implements StorageProvider { ... }         // production
class MinIOStorage implements StorageProvider { ... }      // on-premise
```

### LLM Provider Abstraction

```typescript
// Handled by Vercel AI SDK — supports Claude, OpenAI, Google, etc.
// Switch provider by changing model string
import { anthropic } from '@ai-sdk/anthropic';
import { openai } from '@ai-sdk/openai';
```

---

## 8. Deployment Architecture

### Vercel (Frontend + Light API)
- Next.js app with App Router
- API routes: /api/chat (streaming), /api/webhooks/telegram, /api/auth/*
- Environment: SUPABASE_URL, SUPABASE_ANON_KEY, ANTHROPIC_API_KEY, LANGFUSE_*
- Auto-deploy on git push
- Preview deployments for testing

### Cloud Backend (Heavy Processing)
- Python (FastAPI) or Node.js service
- Endpoints: /process (parse + chunk + embed), /agent/execute
- Communicates with Vercel via REST API
- Connects to same Supabase instance
- Deploy via Docker on AWS/GCP/DO VM
- CI/CD via GitHub Actions (existing pipeline)

### Communication: Vercel ↔ Cloud Backend
- REST API with shared auth token
- Vercel calls backend for: file processing, agent execution
- Backend writes results directly to Supabase (chunks, embeddings, status updates)
- Future: upgrade to message queue (BullMQ/SQS) if needed

---

## 9. External Services & Costs (Demo Phase)

| Service | Free Tier | Paid Tier | Estimated Monthly |
|---------|-----------|-----------|-------------------|
| Vercel | Hobby (free) | Pro $20/mo | $0 (free) |
| Supabase | 500MB DB, 1GB storage | Pro $25/mo | $0 (free) |
| Claude API | Pay-per-use | — | ~$5-15 |
| Gemini Embedding 2 | Rate-limited free | $0.20/1M tokens | ~$1-3 |
| Langfuse Cloud | 50k observations/mo | $59/mo | $0 (free) |
| Cloud VM (backend) | — | ~$5-20/mo | ~$5-10 |
| Telegram Bot API | Free | — | $0 |
| **Total** | | | **~$10-30/month** |

---

## 10. Build Timeline (5-10 hours/week)

### Weeks 1-2: Skeleton + Infrastructure
- [ ] Next.js project with Tailwind + shadcn/ui
- [ ] Supabase project: database schema, RLS policies, storage buckets
- [ ] Auth flow (login, register, session)
- [ ] Shared layout: sidebar, navigation, responsive design
- [ ] Vercel deployment + CI/CD
- [ ] Langfuse integration (basic tracing)
- [ ] Cloud backend skeleton (FastAPI or Node)

### Weeks 3-5: Module 1 — RAG Knowledge Base
- [ ] Knowledge CRUD (create, list, assign groups)
- [ ] Document upload → Supabase Storage
- [ ] Cloud backend: file parsing → chunking → Gemini Embedding 2 → pgvector
- [ ] Chat interface with streaming (Vercel AI SDK + Claude)
- [ ] RAG retrieval with permission-filtered vector search
- [ ] Citations display (source document, chunk reference)

### Weeks 6-8: Module 2 — AI Agent with Tools
- [ ] Agent orchestrator (plan → execute → respond)
- [ ] Tool registry (search_knowledge, query_database, etc.)
- [ ] Human-in-the-loop approval flow
- [ ] Agent conversation history
- [ ] Tool execution logging (Langfuse)

### Weeks 9-11: Module 3 — Telegram Integration
- [ ] Telegram bot setup (BotFather)
- [ ] Webhook receiver on Vercel
- [ ] Messaging Abstraction Layer
- [ ] TelegramAdapter implementation
- [ ] Connect to Module 1 + 2
- [ ] User identification (Telegram user → Conek user mapping)
- [ ] Polish: typing indicators, error handling, rate limiting

### Week 12: Polish + Demo Prep
- [ ] UI polish, loading states, error handling
- [ ] Demo script preparation
- [ ] One-pager PDF
- [ ] Sample data / knowledge bases for demo scenarios

---

## 11. Project Structure

```
conek-platform/
├── apps/
│   └── web/                    # Next.js app (Vercel)
│       ├── app/
│       │   ├── (auth)/         # Login, register
│       │   ├── (dashboard)/    # Main app
│       │   │   ├── knowledge/  # Knowledge base management
│       │   │   ├── chat/       # Chat interface
│       │   │   ├── agent/      # Agent interface
│       │   │   └── settings/   # User, group, admin settings
│       │   └── api/
│       │       ├── chat/       # Streaming chat endpoint
│       │       ├── webhooks/   # Telegram, WhatsApp webhooks
│       │       └── process/    # Proxy to cloud backend
│       ├── components/
│       │   ├── ui/             # shadcn/ui components
│       │   ├── chat/           # Chat-specific components
│       │   ├── knowledge/      # Knowledge-specific components
│       │   └── layout/         # Shared layout components
│       ├── lib/
│       │   ├── supabase/       # Supabase client + helpers
│       │   ├── ai/             # LLM + embedding abstractions
│       │   ├── channels/       # Messaging abstraction layer
│       │   └── langfuse/       # Observability helpers
│       └── package.json
│
├── services/
│   └── processor/              # Cloud backend (Python/Node)
│       ├── api/                # FastAPI routes
│       ├── processors/         # File parsing, chunking
│       ├── embeddings/         # Embedding provider abstraction
│       ├── agents/             # Agent execution engine
│       └── Dockerfile
│
├── supabase/
│   ├── migrations/             # SQL migrations
│   └── seed.sql                # Demo seed data
│
└── docs/
    └── architecture.md         # This document
```

---

## 12. Key Design Principles

1. **Zero-ops for demo phase** — Vercel + Supabase + managed APIs. No servers to babysit.
2. **Always demo-ready** — push to deploy. Share link to clients instantly.
3. **Abstraction layers everywhere** — swap embedding model, storage provider, chat channel, or LLM without touching business logic.
4. **Permission by design** — RLS at database level. Application code never needs to manually filter by access.
5. **Revenue before scale** — don't over-engineer. Build what demos well, refine based on client feedback.
